import { ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import type { Id, Doc } from "./_generated/dataModel";
import type { QueryCtx, MutationCtx } from "./_generated/server";
import { day, isDate } from "../lib/catalog";

export async function unavailable(
  ctx: QueryCtx,
  tool: Id<"tools">,
  start: string,
  end: string,
  today: string,
) {
  // An unreturned, overdue tool blocks new reservations until it comes back.
  const first = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("tool", tool).eq("status", "approved"))
    .first();
  if (!first || first.end < today) return first;
  const last = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) =>
      q.eq("tool", tool).eq("status", "approved").lte("start", end),
    )
    .order("desc")
    .first();
  return last && last.end >= start ? last : null;
}

export async function checkRange(
  ctx: QueryCtx,
  tool: Id<"tools">,
  start: string,
  end: string,
) {
  const today = day();
  if (!isDate(start) || !isDate(end) || start < today || end < start)
    throw new ConvexError("Choose valid dates starting today or later.");
  if (await unavailable(ctx, tool, start, end, today))
    throw new ConvexError("This tool is already on loan for those dates.");
}

export async function notify(
  ctx: MutationCtx,
  loan: Id<"loans">,
  recipient: Id<"members">,
  kind: Doc<"loans">["status"],
) {
  const id = await ctx.db.insert("events", {
    loan,
    recipient,
    kind,
    state: "queued",
    attempts: 1,
  });
  await scheduleAttempt(ctx, id, 1);
}

// A lost network action must not strand a queued event.
export const receiptWaitMs = [20_000, 60_000, 300_000, 20_000];
export async function scheduleAttempt(
  ctx: MutationCtx,
  id: Id<"events">,
  attempt: number,
) {
  await ctx.scheduler.runAfter(0, internal.automation.deliver, { id });
  await ctx.scheduler.runAfter(
    receiptWaitMs[attempt - 1],
    internal.automation.checkReceipt,
    { id, attempt },
  );
}
