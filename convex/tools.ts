import {
  paginationOptsValidator,
  paginationResultValidator,
  type PaginationResult,
} from "convex/server";
import { ConvexError, v } from "convex/values";
import {
  catalogAction,
  authenticatedQuery,
  authenticatedMutation,
} from "./access";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalQuery } from "./_generated/server";
import { pageOptions } from "./limits";
import { listing } from "./schema";

import { boardDay } from "./calendar";
import { unavailable, notify } from "./reservations";

const filters = {
  category: v.optional(listing.category),
  paginationOpts: paginationOptsValidator,
};

export const available = catalogAction({
  args: {
    category: filters.category,
    paginationOpts: v.object({
      numItems: v.number(),
      cursor: v.union(v.string(), v.null()),
    }),
  },
  handler: async (
    ctx,
    args,
  ): Promise<PaginationResult<Pick<Doc<"tools">, "name" | "category">>> =>
    ctx.runQuery(internal.tools.catalogPage, args),
});

export const catalogPage = internalQuery({
  returns: paginationResultValidator(
    v.object({ name: listing.name, category: listing.category }),
  ),
  args: filters,
  handler: async (ctx, { category, paginationOpts }) => {
    const today = await boardDay(ctx);
    const result = await ctx.db
      .query("tools")
      .withIndex("by_category", (q) => {
        const visible = q.eq("removed", false);
        return category ? visible.eq("category", category) : visible;
      })
      .paginate(pageOptions(paginationOpts));
    const rows = await Promise.all(
      result.page.map(async (tool) =>
        (await unavailable(ctx, tool._id, today, today, today))
          ? null
          : { name: tool.name, category: tool.category },
      ),
    );
    return { ...result, page: rows.filter((row) => row !== null) };
  },
});

export const board = authenticatedQuery({
  args: { ...filters, mine: v.boolean() },
  handler: async (ctx, { category, paginationOpts, mine }) => {
    const { id: memberId } = ctx.viewer;
    const today = await boardDay(ctx);
    if (mine && !memberId)
      return { page: [], isDone: true, continueCursor: "" };
    const selection =
      mine && memberId
        ? ctx.db.query("tools").withIndex("by_owner", (q) => {
            const visible = q.eq("owner", memberId).eq("removed", false);
            return category ? visible.eq("category", category) : visible;
          })
        : ctx.db.query("tools").withIndex("by_category", (q) => {
            const visible = q.eq("removed", false);
            return category ? visible.eq("category", category) : visible;
          });
    const result = await selection
      .order("desc")
      .paginate(pageOptions(paginationOpts));
    const page = await Promise.all(
      result.page.map(async (tool) => {
        const owner = await ctx.db.get("members", tool.owner);
        const loan = await unavailable(ctx, tool._id, today, today, today);
        return {
          ...tool,
          lender: owner!.name,
          trusted: owner!.trusted,
          due: loan?.end ?? null,
        };
      }),
    );
    return { ...result, page };
  },
});

export const save = authenticatedMutation({
  args: { id: v.optional(v.id("tools")), ...listing },
  handler: async (ctx, { id, ...fields }) => {
    const name = fields.name.trim(),
      description = fields.description.trim();
    if (!name || name.length > 70 || !description || description.length > 320)
      throw new ConvexError("Enter a tool name and short description.");
    const owner = ctx.viewer.id;
    const values = { ...fields, name, description };
    if (!id)
      return ctx.db.insert("tools", { ...values, owner, removed: false });
    const tool = await ctx.db.get("tools", id);
    if (!tool || tool.owner !== owner || tool.removed)
      throw new ConvexError("Only the owner can edit an active listing.");
    await ctx.db.patch("tools", id, values);
    return id;
  },
});

export const remove = authenticatedMutation({
  args: { id: v.id("tools") },
  handler: async (ctx, { id }) => {
    const { viewer } = ctx;
    const tool = await ctx.db.get("tools", id);
    if (!tool || tool.removed || (!viewer.admin && viewer.id !== tool.owner))
      throw new ConvexError("You cannot remove this listing.");
    await ctx.db.patch("tools", id, { removed: true });
    if (viewer.admin)
      await ctx.db.insert("audit", {
        actor: viewer.id,
        change: { kind: "removed", tool: id },
      });
    // Keep approved loans returnable and preserve the history.
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("tool", id).eq("status", "pending"))
      .take(50);
    for (const loan of pending) {
      await ctx.db.patch("loans", loan._id, { status: "declined" });
      await notify(ctx, loan._id, loan.borrower, "declined");
    }
  },
});
