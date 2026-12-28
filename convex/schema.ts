import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { categories, conditions } from "../lib/catalog";

export const listing = {
  name: v.string(),
  category: v.union(...categories.map((x) => v.literal(x))),
  condition: v.union(...conditions.map((x) => v.literal(x))),
  description: v.string(),
};
export const loanStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
  v.literal("withdrawn"),
);
export default defineSchema({
  audit: defineTable({
    actor: v.id("members"),
    change: v.union(
      v.object({
        kind: v.union(v.literal("trusted"), v.literal("untrusted")),
        member: v.id("members"),
      }),
      v.object({ kind: v.literal("removed"), tool: v.id("tools") }),
    ),
  }),
  members: defineTable({
    identity: v.string(),
    name: v.string(),
    trusted: v.boolean(),
  }).index("by_identity", ["identity"]),
  tools: defineTable({
    ...listing,
    owner: v.id("members"),
    removed: v.boolean(),
  })
    .index("by_category", ["removed", "category"])
    .index("by_owner", ["owner", "removed", "category"]),
  loans: defineTable({
    tool: v.id("tools"),
    owner: v.id("members"),
    borrower: v.id("members"),
    start: v.string(),
    end: v.string(),
    status: loanStatus,
  })
    .index("by_tool", ["tool", "status", "start"])
    .index("by_owner", ["owner"])
    .index("by_borrower", ["borrower"])
    .index("by_due", ["status", "end"]),
  events: defineTable({
    loan: v.id("loans"),
    recipient: v.id("members"),
    kind: v.union(loanStatus, v.literal("reminder")),
    state: v.union(v.literal("queued"), v.literal("sent"), v.literal("failed")),
    attempts: v.number(),
    sentAt: v.optional(v.number()),
    reminderDay: v.optional(v.string()),
  })
    .index("by_loan", ["loan"])
    .index("by_reminder", ["loan", "reminderDay"])
    .index("by_recipient", ["recipient", "state", "sentAt"]),
  clock: defineTable({
    today: v.string(),
    lastLookup: v.optional(v.string()),
    missedLookup: v.optional(v.string()),
  }),
});
