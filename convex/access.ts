import { ConvexError } from "convex/values";
import {
  customCtx,
  customAction,
  customMutation,
  customQuery,
} from "convex-helpers/server/customFunctions";
import { limits, limitRequest } from "./limits";
import {
  action,
  env,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";

async function requireIdentity(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("Sign in to continue.");
  const admin = (env.ADMIN_SUBJECTS ?? "")
    .split(",")
    .some(
      (subject) => subject.trim() !== "" && subject.trim() === identity.subject,
    );
  return { identity, admin };
}

async function loadViewer(ctx: QueryCtx) {
  const { identity, admin } = await requireIdentity(ctx);
  const member = await ctx.db
    .query("members")
    .withIndex("by_identity", (q) => q.eq("identity", identity.tokenIdentifier))
    .unique();
  const name =
    member?.name ??
    (identity.name || identity.givenName || "").trim().slice(0, 70);
  return {
    tokenIdentifier: identity.tokenIdentifier,
    viewer: { id: member?._id ?? null, name: name || "Neighbor", admin },
  };
}

export const catalogAction = customAction(
  action,
  customCtx(async (ctx) => {
    const limit = await limitRequest(ctx, "catalog");
    if (!limit.ok)
      throw new ConvexError("Too many requests. Try again in a moment.");
    return {};
  }),
);

export const authenticatedQuery = customQuery(
  query,
  customCtx(async (ctx) => {
    const { viewer } = await loadViewer(ctx);
    return { viewer };
  }),
);

async function writer(ctx: MutationCtx, adminOnly = false) {
  const { viewer, tokenIdentifier } = await loadViewer(ctx);
  if (adminOnly && !viewer.admin)
    throw new ConvexError("Admin access required.");
  const limit = await limits.limit(ctx, "write", { key: tokenIdentifier });
  if (!limit.ok)
    throw new ConvexError(
      "Too many changes. Please wait a moment and try again.",
    );
  const id =
    viewer.id ??
    (await ctx.db.insert("members", {
      identity: tokenIdentifier,
      name: viewer.name,
      trusted: false,
    }));
  return { viewer: { ...viewer, id } };
}

export const authenticatedMutation = customMutation(
  mutation,
  customCtx((ctx) => writer(ctx)),
);
export const adminMutation = customMutation(
  mutation,
  customCtx((ctx) => writer(ctx, true)),
);
export const adminQuery = customQuery(
  query,
  customCtx(async (ctx) => {
    const { admin } = await requireIdentity(ctx);
    if (!admin) throw new ConvexError("Admin access required.");
    return {};
  }),
);
