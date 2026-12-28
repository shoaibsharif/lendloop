import { ConvexError, v } from "convex/values";
import { adminMutation, authenticatedQuery } from "./access";

export const me = authenticatedQuery({
  args: {},
  returns: v.object({
    id: v.union(v.id("members"), v.null()),
    name: v.string(),
    admin: v.boolean(),
  }),
  handler: (ctx) => ctx.viewer,
});

export const trust = adminMutation({
  args: { id: v.id("members"), trusted: v.boolean() },
  handler: async (ctx, { id, trusted }) => {
    const lender = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("owner", id))
      .first();
    const member = await ctx.db.get("members", id);
    if (!lender || !member) throw new ConvexError("Lender not found.");
    if (member.trusted === trusted) return;
    await ctx.db.insert("audit", {
      actor: ctx.viewer.id,
      change: { kind: trusted ? "trusted" : "untrusted", member: id },
    });
    await ctx.db.patch("members", id, { trusted });
  },
});
