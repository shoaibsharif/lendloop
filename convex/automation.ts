import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internal } from "./_generated/api";
import {
  env,
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { day } from "../lib/catalog";
import { syncDay } from "./calendar";
import { authenticatedQuery, adminQuery } from "./access";
import { scheduleAttempt, receiptWaitMs } from "./reservations";
import { sign } from "./signatures";

const eventArgs = { id: v.id("events") };
export const deliver = internalAction({
  args: eventArgs,
  handler: async (_ctx, { id }): Promise<void> => {
    try {
      if (!env.NOTIFY_SECRET || !env.N8N_WEBHOOK_URL)
        throw Error("Missing integration settings");
      const response = await fetch(env.N8N_WEBHOOK_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(await sign(env.NOTIFY_SECRET, "request", id)),
        signal: AbortSignal.timeout(15000),
        redirect: "error",
      });
      if (!response.ok) throw Error("Webhook HTTP " + response.status);
    } catch (err) {
      console.warn(
        "Notification delivery attempt failed",
        id,
        err instanceof Error ? err.name : "error",
      );
    }
  },
});

export const checkReceipt = internalMutation({
  args: { ...eventArgs, attempt: v.number() },
  handler: async (ctx, { id, attempt }) => {
    const event = await ctx.db.get("events", id);
    if (event?.state !== "queued" || event.attempts !== attempt) return;
    if (attempt >= receiptWaitMs.length) {
      await ctx.db.patch("events", id, { state: "failed" });
      console.error("Delivery exhausted", id);
      return;
    }
    await ctx.db.patch("events", id, { attempts: attempt + 1 });
    await scheduleAttempt(ctx, id, attempt + 1);
  },
});

export const noteLookup = internalMutation({
  args: { date: v.string() },
  handler: async (ctx, { date }) => {
    if (date !== day()) return;
    const clock = await syncDay(ctx);
    await ctx.db.patch("clock", clock, {
      lastLookup: date,
      missedLookup: undefined,
    });
  },
});

export const checkDaily = internalMutation({
  args: {},
  handler: async (ctx) => {
    const id = await syncDay(ctx);
    const clock = await ctx.db.get("clock", id);
    if (clock?.lastLookup === day() || clock?.missedLookup === day()) return;
    await ctx.db.patch("clock", id, { missedLookup: day() });
    console.error("Overdue lookup missing", day());
  },
});

export const missedLookup = adminQuery({
  args: {},
  handler: async (ctx) =>
    (await ctx.db.query("clock").unique())?.missedLookup ?? null,
});

export const overdue = internalQuery({
  args: { today: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { today, paginationOpts }) => {
    const page = await ctx.db
      .query("loans")
      .withIndex("by_due", (q) => q.eq("status", "approved").lt("end", today))
      .paginate(paginationOpts);
    return {
      ids: page.page.map((loan) => loan._id),
      cursor: page.isDone ? null : page.continueCursor,
    };
  },
});

// Sending to the local inbox and recording delivery are one transaction.
export const record = internalMutation({
  args: {
    action: v.union(v.literal("notify"), v.literal("remind")),
    data: v.string(),
  },
  handler: async (ctx, { action, data }) => {
    if (action === "notify") {
      const id = ctx.db.normalizeId("events", data);
      const event = id && (await ctx.db.get("events", id));
      if (!event || event.kind === "reminder") return "invalid";
      if (event.state === "sent") return "duplicate";
      await ctx.db.patch("events", event._id, {
        state: "sent",
        sentAt: Date.now(),
      });
      return "sent";
    }
    const [date, rawId, ...extra] = data.split("/");
    if (date !== day() || !rawId || extra.length) return "invalid";
    const id = ctx.db.normalizeId("loans", rawId);
    const loan = id && (await ctx.db.get("loans", id));
    if (!loan) return "invalid";
    if (loan.status !== "approved" || loan.end >= date) return "skipped";
    const previous = await ctx.db
      .query("events")
      .withIndex("by_reminder", (q) =>
        q.eq("loan", loan._id).eq("reminderDay", date),
      )
      .unique();
    if (previous) return "duplicate";
    await ctx.db.insert("events", {
      loan: loan._id,
      recipient: loan.borrower,
      kind: "reminder",
      state: "sent",
      sentAt: Date.now(),
      attempts: 1,
      reminderDay: date,
    });
    return "sent";
  },
});

export const inbox = authenticatedQuery({
  args: {},
  handler: async (ctx) => {
    const recipient = ctx.viewer.id;
    if (!recipient) return [];
    const rows = await ctx.db
      .query("events")
      .withIndex("by_recipient", (q) =>
        q.eq("recipient", recipient).eq("state", "sent"),
      )
      .order("desc")
      .take(10);
    return await Promise.all(
      rows.map(async (e) => {
        const loan = await ctx.db.get("loans", e.loan);
        const tool = await ctx.db.get("tools", loan!.tool);
        return { id: e._id, name: tool!.name, kind: e.kind, at: e.sentAt! };
      }),
    );
  },
});
