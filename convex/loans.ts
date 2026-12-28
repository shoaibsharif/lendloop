import { pageOptions } from "./limits";
import { paginationOptsValidator, type PaginationResult } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import {
  authenticatedMutation,
  authenticatedQuery,
  adminQuery,
} from "./access";
import { checkRange, notify } from "./reservations";
import { syncDay } from "./calendar";
import { day } from "../lib/catalog";

export const request = authenticatedMutation({
  args: { tool: v.id("tools"), start: v.string(), end: v.string() },
  handler: async (ctx, args) => {
    const borrower = ctx.viewer.id;
    const item = await ctx.db.get("tools", args.tool);
    if (!item || item.removed) throw new ConvexError("Listing unavailable.");
    if (item.owner === borrower) throw new ConvexError("You own this tool.");
    await checkRange(ctx, item._id, args.start, args.end);
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) =>
        q.eq("tool", item._id).eq("status", "pending"),
      )
      .take(50);
    if (pending.some((l) => l.borrower === borrower))
      throw new ConvexError(
        "You already have a pending request for this tool.",
      );
    if (pending.length === 50)
      throw new ConvexError(
        "This listing has reached its pending request limit.",
      );
    const id = await ctx.db.insert("loans", {
      ...args,
      owner: item.owner,
      borrower,
      status: "pending",
    });
    await notify(ctx, id, item.owner, "pending");
    return id;
  },
});

export const change = authenticatedMutation({
  args: {
    id: v.id("loans"),
    status: v.union(
      v.literal("approved"),
      v.literal("declined"),
      v.literal("returned"),
      v.literal("withdrawn"),
    ),
  },
  handler: async (ctx, { id, status }) => {
    const loan = await ctx.db.get("loans", id);
    const withdrawing = status === "withdrawn";
    if (!loan || ctx.viewer.id !== (withdrawing ? loan.borrower : loan.owner))
      throw new ConvexError("You cannot change this request.");
    if (loan.status !== (status === "returned" ? "approved" : "pending"))
      throw new ConvexError("This request has already changed.");
    if (status === "approved") {
      const tool = await ctx.db.get("tools", loan.tool);
      if (!tool || tool.removed) throw new ConvexError("Listing unavailable.");
      await checkRange(ctx, loan.tool, loan.start, loan.end);
      await syncDay(ctx);
    }
    if (status === "returned" && loan.start > day())
      throw new ConvexError("The loan has not started yet.");
    await ctx.db.patch("loans", id, { status });
    await notify(ctx, id, withdrawing ? loan.owner : loan.borrower, status);
  },
});

async function withDetails(
  ctx: QueryCtx,
  result: PaginationResult<Doc<"loans">>,
) {
  const page = await Promise.all(
    result.page.map(async (loan) => {
      const [tool, owner, borrower, events] = await Promise.all([
        ctx.db.get("tools", loan.tool),
        ctx.db.get("members", loan.owner),
        ctx.db.get("members", loan.borrower),
        ctx.db
          .query("events")
          .withIndex("by_loan", (q) => q.eq("loan", loan._id))
          .order("desc")
          .take(3),
      ]);
      return {
        ...loan,
        name: tool!.name,
        category: tool!.category,
        lender: owner!.name,
        requester: borrower!.name,
        events: events.map((e) => ({
          kind: e.kind,
          state: e.state,
          at: e.sentAt ?? e._creationTime,
        })),
      };
    }),
  );

  return { ...result, page };
}

export const list = authenticatedQuery({
  args: {
    view: v.union(v.literal("incoming"), v.literal("requests")),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, { view, paginationOpts }) => {
    const memberId = ctx.viewer.id;
    if (!memberId) return { page: [], isDone: true, continueCursor: "" };
    const loans = ctx.db.query("loans");
    const selection =
      view === "incoming"
        ? loans.withIndex("by_owner", (q) => q.eq("owner", memberId))
        : loans.withIndex("by_borrower", (q) => q.eq("borrower", memberId));
    return withDetails(
      ctx,
      await selection.order("desc").paginate(pageOptions(paginationOpts)),
    );
  },
});

export const all = adminQuery({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) =>
    withDetails(
      ctx,
      await ctx.db
        .query("loans")
        .order("desc")
        .paginate(pageOptions(paginationOpts)),
    ),
});
