import { paginationOptsValidator } from "convex/server";
import { adminQuery } from "./access";
import { pageOptions } from "./limits";

export const list = adminQuery({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const result = await ctx.db
      .query("audit")
      .order("desc")
      .paginate(pageOptions(paginationOpts));
    const page = await Promise.all(
      result.page.map(async (entry) => {
        const { change } = entry;
        const actor = await ctx.db.get("members", entry.actor);
        const target =
          change.kind === "removed"
            ? await ctx.db.get("tools", change.tool)
            : await ctx.db.get("members", change.member);
        return {
          id: entry._id,
          at: entry._creationTime,
          actor: actor?.name ?? "Unknown admin",
          kind: change.kind,
          target: target?.name ?? "Unknown",
        };
      }),
    );
    return { ...result, page };
  },
});
