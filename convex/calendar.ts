import {
  internalMutation,
  type QueryCtx,
  type MutationCtx,
} from "./_generated/server";
import { day } from "../lib/catalog";

export async function syncDay(ctx: MutationCtx) {
  const current = await ctx.db.query("clock").unique();
  const today = day();
  if (!current) return await ctx.db.insert("clock", { today });
  if (current.today !== today)
    await ctx.db.patch("clock", current._id, { today });
  return current._id;
}

export const midnight = internalMutation({ args: {}, handler: syncDay });
export async function boardDay(ctx: QueryCtx) {
  return (await ctx.db.query("clock").unique())?.today ?? "";
}
