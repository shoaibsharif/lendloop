import { MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";
import type { ActionCtx } from "./_generated/server";
import type { PaginationOptions } from "convex/server";

export const limits = new RateLimiter(components.rateLimiter, {
  write: { kind: "token bucket", rate: 20, period: MINUTE, capacity: 10 },
  catalog: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 20 },
  workflow: { kind: "token bucket", rate: 600, period: MINUTE, capacity: 300 },
});

export async function limitRequest(
  ctx: ActionCtx,
  route: "catalog" | "workflow",
) {
  const { ip } = await ctx.meta.getRequestMetadata();
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(ip ?? "unknown"),
  );
  const key = Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  return limits.limit(ctx, route, { key });
}

export function pageOptions(opts: PaginationOptions) {
  return {
    ...opts,
    numItems: Math.max(1, Math.min(48, Math.trunc(opts.numItems) || 1)),
    maximumRowsRead: 96,
    maximumBytesRead: 256 * 1024,
  };
}
