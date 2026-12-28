/// <reference types="vite/client" />
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { testApp } from "./setup";
import { api, internal } from "../convex/_generated/api";

import { day } from "../lib/catalog";

const paginationOpts = { cursor: null, numItems: 10 };
const listing = {
  name: "Pliers",
  category: "Hand tools",
  condition: "Good",
  description: "Needle nose",
} as const;
const dates = { start: day(), end: day(2) };
const board = { mine: false, paginationOpts };

beforeEach(() => {
  vi.stubEnv("ADMIN_SUBJECTS", "user_secondary, user_admin");
  vi.useFakeTimers();
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function setup() {
  const t = testApp();
  const owner = t.withIdentity({ subject: "user_owner", name: "Lender" });
  const borrower = t.withIdentity({
    subject: "user_borrower",
    name: "Borrower",
  });
  const outsider = t.withIdentity({
    subject: "user_other",
    name: "Neighbor",
    role: "admin",
    admin: true,
  });
  const admin = t.withIdentity({ subject: "user_admin", name: "Admin" });
  const tool = await owner.mutation(api.tools.save, listing);
  const ownerId = (await owner.query(api.members.me)).id!;
  const id = await borrower.mutation(api.loans.request, { tool, ...dates });
  return { t, owner, borrower, outsider, admin, tool, id, ownerId };
}

test("signed-out callers see exactly name and category and cannot use any private operation", async () => {
  const { t, tool, id, ownerId } = await setup();
  expect(
    (await t.action(api.tools.available, { paginationOpts })).page,
  ).toEqual([{ name: listing.name, category: listing.category }]);
  const calls = [
    () => t.query(api.members.me),
    () => t.query(api.audit.list, { paginationOpts }),
    () => t.query(api.tools.board, board),
    () => t.query(api.loans.list, { view: "incoming", paginationOpts }),
    () => t.query(api.loans.list, { view: "requests", paginationOpts }),
    () => t.query(api.loans.all, { paginationOpts }),
    () => t.query(api.automation.inbox),
    () => t.mutation(api.tools.save, listing),
    () => t.mutation(api.tools.remove, { id: tool }),
    () => t.mutation(api.loans.request, { tool, ...dates }),
    () => t.mutation(api.loans.change, { id, status: "approved" }),
    () => t.mutation(api.members.trust, { id: ownerId, trusted: true }),
  ];
  for (const call of calls)
    await expect(call()).rejects.toThrow(/Sign in to continue/);
});

test("only owners can edit and only owners or admins can remove listings", async () => {
  const { owner, outsider, admin, tool, borrower } = await setup();
  const edit = { ...listing, id: tool, name: "Fine pliers" };
  for (const actor of [outsider, borrower, admin])
    await expect(actor.mutation(api.tools.save, edit)).rejects.toThrow(
      /Only the owner/,
    );
  await expect(
    outsider.mutation(api.tools.remove, { id: tool }),
  ).rejects.toThrow(/cannot remove/);
  expect((await outsider.query(api.members.me)).id).toBeNull();
  await owner.mutation(api.tools.save, edit);
  expect(
    (await owner.query(api.tools.board, { ...board, mine: true })).page[0].name,
  ).toBe(edit.name);
  expect(
    (await borrower.query(api.tools.board, { ...board, mine: true })).page,
  ).toEqual([]);
  await admin.mutation(api.tools.remove, { id: tool });
  expect((await owner.query(api.tools.board, board)).page).toEqual([]);
  expect(
    (await borrower.query(api.loans.list, { paginationOpts, view: "requests" }))
      .page[0].status,
  ).toBe("declined");
});

test("a supplied role claim cannot grant admin powers and trusted status is not a role", async () => {
  const { owner, outsider, admin, ownerId, id } = await setup();
  expect((await outsider.query(api.members.me)).admin).toBe(false);
  await expect(
    outsider.mutation(api.members.trust, { id: ownerId, trusted: true }),
  ).rejects.toThrow(/Admin access required/);
  expect((await owner.query(api.tools.board, board)).page[0].trusted).toBe(
    false,
  );
  await admin.mutation(api.members.trust, { id: ownerId, trusted: true });
  expect((await owner.query(api.tools.board, board)).page[0].trusted).toBe(
    true,
  );
  for (const actor of [owner, outsider])
    await expect(
      actor.query(api.loans.all, { paginationOpts }),
    ).rejects.toThrow(/Admin access required/);
  expect(
    (await admin.query(api.loans.all, { paginationOpts })).page.map(
      (l) => l._id,
    ),
  ).toEqual([id]);
  vi.stubEnv("ADMIN_SUBJECTS", "");
  await expect(admin.query(api.loans.all, { paginationOpts })).rejects.toThrow(
    /Admin access required/,
  );
});

test("personal loan views and inboxes only contain the caller's records", async () => {
  const { t, owner, borrower, outsider, admin, id } = await setup();
  await outsider.mutation(api.tools.save, { ...listing, name: "Spade" });
  const incoming = { view: "incoming", paginationOpts } as const;
  const requests = { view: "requests", paginationOpts } as const;
  expect(
    (await owner.query(api.loans.list, incoming)).page.map((l) => l._id),
  ).toEqual([id]);
  expect(
    (await borrower.query(api.loans.list, requests)).page.map((l) => l._id),
  ).toEqual([id]);
  expect((await borrower.query(api.loans.list, incoming)).page).toEqual([]);
  expect((await owner.query(api.loans.list, requests)).page).toEqual([]);
  const event = await t.run((ctx) => ctx.db.query("events").unique());
  await t.mutation(internal.automation.record, {
    action: "notify",
    data: event!._id,
  });
  expect((await owner.query(api.automation.inbox)).map((e) => e.kind)).toEqual([
    "pending",
  ]);
  for (const actor of [outsider, admin]) {
    expect((await actor.query(api.loans.list, incoming)).page).toEqual([]);
    expect((await actor.query(api.loans.list, requests)).page).toEqual([]);
    expect(await actor.query(api.automation.inbox)).toEqual([]);
  }
  expect(await borrower.query(api.automation.inbox)).toEqual([]);
});

test("only the lender can decide and confirm return, even for an admin", async () => {
  const { owner, borrower, outsider, admin, id, tool, t } = await setup();
  await expect(
    owner.mutation(api.loans.request, { tool, ...dates }),
  ).rejects.toThrow(/own this tool/);
  for (const actor of [borrower, outsider, admin]) {
    for (const status of ["approved", "declined"] as const) {
      await expect(
        actor.mutation(api.loans.change, { id, status }),
      ).rejects.toThrow(/cannot change/);
    }
  }
  await expect(
    owner.mutation(api.loans.change, { id, status: "returned" }),
  ).rejects.toThrow(/already changed/);
  await owner.mutation(api.loans.change, { id, status: "approved" });
  expect(
    (await t.action(api.tools.available, { paginationOpts })).page,
  ).toEqual([]);
  for (const actor of [borrower, outsider, admin])
    await expect(
      actor.mutation(api.loans.change, { id, status: "returned" }),
    ).rejects.toThrow(/cannot change/);
  await owner.mutation(api.loans.change, { id, status: "returned" });
  expect(
    (await t.action(api.tools.available, { paginationOpts })).page,
  ).toHaveLength(1);
  expect(
    await t.run(async (ctx) =>
      (await ctx.db.query("events").take(10)).map((e) => e.kind),
    ),
  ).toEqual(["pending", "approved", "returned"]);
});

test("only the borrower can withdraw a pending request", async () => {
  const { owner, borrower, outsider, admin, id, tool } = await setup();
  for (const actor of [owner, outsider, admin])
    await expect(
      actor.mutation(api.loans.change, { id, status: "withdrawn" }),
    ).rejects.toThrow(/cannot change/);
  await borrower.mutation(api.loans.change, { id, status: "withdrawn" });
  await expect(
    owner.mutation(api.loans.change, { id, status: "approved" }),
  ).rejects.toThrow(/already changed/);
  const other = await borrower.mutation(api.loans.request, { tool, ...dates });
  await owner.mutation(api.loans.change, { id: other, status: "declined" });
  await expect(
    borrower.mutation(api.loans.change, { id: other, status: "withdrawn" }),
  ).rejects.toThrow(/already changed/);
});

test("client-supplied ownership, loan status and admin views fail argument validation", async () => {
  const { owner, outsider, tool, ownerId } = await setup();
  const overrideOwner = { ...listing, owner: ownerId };
  const overrideBorrower = {
    tool,
    ...dates,
    borrower: ownerId,
    status: "approved",
  };
  await expect(
    outsider.mutation(api.tools.save, overrideOwner),
  ).rejects.toThrow(/owner/);
  await expect(
    outsider.mutation(api.loans.request, overrideBorrower),
  ).rejects.toThrow(/borrower|status/);
  await expect(
    // @ts-expect-error Direct callers can submit a view outside the client type.
    owner.query(api.loans.list, { paginationOpts, view: "admin" }),
  ).rejects.toThrow(/admin|view/);
  expect((await owner.query(api.tools.board, board)).page).toHaveLength(1);
});

test("approval rechecks availability after a competing request succeeds", async () => {
  const { outsider, owner, tool, id } = await setup();
  const second = await outsider.mutation(api.loans.request, {
    tool,
    start: dates.end,
    end: day(3),
  });
  await owner.mutation(api.loans.change, { id, status: "approved" });
  await expect(
    owner.mutation(api.loans.change, { id: second, status: "approved" }),
  ).rejects.toThrow(/already on loan/);
  expect(
    (await outsider.query(api.loans.list, { view: "requests", paginationOpts }))
      .page[0].status,
  ).toBe("pending");
});

test("admins see one entry per effective moderation change and nobody else sees the log", async () => {
  const { admin, outsider, owner, tool, ownerId } = await setup();
  await expect(
    outsider.query(api.audit.list, { paginationOpts }),
  ).rejects.toThrow(/Admin access/);
  await expect(
    owner.mutation(api.members.trust, { id: ownerId, trusted: true }),
  ).rejects.toThrow(/Admin access/);
  await admin.mutation(api.members.trust, { id: ownerId, trusted: true });
  await admin.mutation(api.members.trust, { id: ownerId, trusted: true });
  await admin.mutation(api.members.trust, { id: ownerId, trusted: false });
  await admin.mutation(api.tools.remove, { id: tool });
  await expect(admin.mutation(api.tools.remove, { id: tool })).rejects.toThrow(
    /cannot remove/,
  );
  const changes = (await admin.query(api.audit.list, { paginationOpts })).page;
  expect(
    changes.map(({ actor, kind, target }) => [actor, kind, target]),
  ).toEqual([
    ["Admin", "removed", "Pliers"],
    ["Admin", "untrusted", "Lender"],
    ["Admin", "trusted", "Lender"],
  ]);
  expect(JSON.stringify(changes)).not.toContain("user_owner");
  await expect(owner.query(api.audit.list, { paginationOpts })).rejects.toThrow(
    /Admin access/,
  );
});

test("successful writes share one per-member budget that refills", async () => {
  const { owner, admin, tool } = await setup();
  for (let i = 0; i < 9; i++)
    await owner.mutation(api.tools.save, { ...listing, id: tool });
  await expect(owner.mutation(api.tools.remove, { id: tool })).rejects.toThrow(
    /Too many/,
  );
  await admin.mutation(api.tools.save, listing);
  vi.setSystemTime(Date.now() + 3100);
  await owner.mutation(api.tools.remove, { id: tool });
});

test("a later reservation cannot mask an earlier overdue loan", async () => {
  const { owner, borrower, outsider, tool, id } = await setup();
  await owner.mutation(api.loans.change, { id, status: "approved" });
  const next = await outsider.mutation(api.loans.request, {
    tool,
    start: day(5),
    end: day(6),
  });
  await owner.mutation(api.loans.change, { id: next, status: "approved" });
  vi.setSystemTime(Date.parse(day(3)));
  const later = { tool, start: day(6), end: day(7) };
  await expect(borrower.mutation(api.loans.request, later)).rejects.toThrow(
    /already on loan/,
  );
  await owner.mutation(api.loans.change, { id, status: "returned" });
  await borrower.mutation(api.loans.request, later);
});

test("competing approvals for an overlapping date only confirm one borrower", async () => {
  const { owner, outsider, tool, id } = await setup();
  const other = await outsider.mutation(api.loans.request, {
    tool,
    start: dates.end,
    end: day(5),
  });
  const outcomes = await Promise.allSettled(
    [id, other].map((id) =>
      owner.mutation(api.loans.change, { id, status: "approved" }),
    ),
  );
  expect(outcomes.map((outcome) => outcome.status).sort()).toEqual([
    "fulfilled",
    "rejected",
  ]);
  const loans = await owner.query(api.loans.list, {
    view: "incoming",
    paginationOpts,
  });
  expect(loans.page.map((l) => l.status).sort()).toEqual([
    "approved",
    "pending",
  ]);
});

test("the anonymous catalog budget follows the server's request IP across filters", async () => {
  const { t } = await setup();
  const client = t.withRequestMetadata({ ip: "203.0.113.1" });
  for (let i = 0; i < 20; i++)
    await client.action(api.tools.available, { paginationOpts });
  await expect(
    client.action(api.tools.available, { paginationOpts, category: "Garden" }),
  ).rejects.toThrow(/Too many/);
  const other = t.withRequestMetadata({ ip: "203.0.113.2" });
  expect(
    (await other.action(api.tools.available, { paginationOpts })).page,
  ).toHaveLength(1);
  vi.setSystemTime(Date.now() + 1100);
  expect(
    (await client.action(api.tools.available, { paginationOpts })).page,
  ).toHaveLength(1);
});
