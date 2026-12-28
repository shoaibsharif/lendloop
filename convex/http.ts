import { httpRouter } from "convex/server";
import { env, httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { verify } from "./signatures";
import { day } from "../lib/catalog";

import { limitRequest } from "./limits";

async function readEnvelope(req: Request) {
  const maxBytes = 1024;
  if (Number(req.headers.get("Content-Length")) > maxBytes) return null;
  const reader = req.body?.getReader();
  if (!reader) return "";
  const bytes = new Uint8Array(maxBytes);
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.byteLength > maxBytes) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, offset);
    offset += value.byteLength;
  }
  return new TextDecoder().decode(bytes.subarray(0, offset));
}
const http = httpRouter();
for (const action of ["overdue", "notify", "remind"] as const) {
  http.route({
    method: "POST",
    path: "/n8n/" + action,
    handler: httpAction(async (ctx, req) => {
      if (!env.CALLBACK_SECRET) return new Response(null, { status: 503 });
      const limit = await limitRequest(ctx, "workflow");
      if (!limit.ok)
        return new Response(null, {
          status: 429,
          headers: {
            "Retry-After": String(
              Math.max(1, Math.ceil(limit.retryAfter / 1000)),
            ),
          },
        });
      const body = await readEnvelope(req);
      if (body === null) return new Response(null, { status: 413 });
      let input: unknown;
      try {
        input = JSON.parse(body);
      } catch {
        return new Response(null, { status: 400 });
      }
      const data = await verify(env.CALLBACK_SECRET, action, input);
      if (data === null) return new Response(null, { status: 401 });
      if (action === "overdue") {
        if (data !== "list") return new Response(null, { status: 400 });
        const date = day();
        const loans: string[] = [];
        let cursor: string | null = null;
        do {
          const page: { ids: string[]; cursor: string | null } =
            await ctx.runQuery(internal.automation.overdue, {
              today: date,
              paginationOpts: { numItems: 100, cursor },
            });
          loans.push(...page.ids);
          cursor = page.cursor;
        } while (cursor);
        await ctx.runMutation(internal.automation.noteLookup, { date });
        return Response.json({ date, loans });
      }
      const result = await ctx.runMutation(internal.automation.record, {
        action,
        data,
      });
      return Response.json(
        { result },
        { status: result === "invalid" ? 400 : 200 },
      );
    }),
  });
}
export default http;
