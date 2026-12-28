import { createHmac, randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { day } from "../lib/catalog";
import { testApp } from "./setup";

const callbackKey = randomUUID();
const outboundKey = randomUUID();
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("CALLBACK_SECRET", callbackKey);
  vi.stubEnv("NOTIFY_SECRET", outboundKey);
  vi.stubEnv("N8N_WEBHOOK_URL", "https://n8n.invalid/webhook/lendloop-request");
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function signed(
  action: string,
  data: string,
  time = Date.now(),
  key = callbackKey,
) {
  const signature = createHmac("sha256", key)
    .update([time, action, data].join("."))
    .digest("hex");
  return { time, data, signature };
}
function post(
  t: Pick<ReturnType<typeof testApp>, "fetch">,
  route: string,
  body: unknown,
) {
  return t.fetch("/n8n/" + route, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function sample() {
  const t = testApp();
  const owner = t.withIdentity({ subject: "owner", name: "Lender" });
  const borrower = t.withIdentity({ subject: "borrower", name: "Borrower" });
  const tool = await owner.mutation(api.tools.save, {
    name: "Drill",
    category: "Power tools",
    condition: "Good",
    description: "Private details",
  });
  const loan = await borrower.mutation(api.loans.request, {
    tool,
    start: day(),
    end: day(1),
  });
  const event = await t.run((ctx) => ctx.db.query("events").unique());
  return { t, owner, borrower, tool, loan, id: event!._id };
}

test("bad signatures, tampered bodies, reused routes, wrong keys and stale times cannot write an inbox", async () => {
  const { t, id, owner } = await sample();
  const good = signed("notify", id);
  for (const body of [
    {},
    { ...good, data: id + "x" },
    { ...good, time: good.time + 1 },
    { ...good, signature: "0".repeat(64) },
    signed("remind", id),
    signed("notify", id, Date.now(), outboundKey),
    signed("notify", id, Date.now() - 300001),
    signed("notify", id, Date.now() + 300001),
  ])
    expect((await post(t, "notify", body)).status).toBe(401);
  expect((await post(t, "overdue", good)).status).toBe(401);
  expect((await post(t, "notify", "é".repeat(600))).status).toBe(413);
  expect(
    (await t.fetch("/n8n/notify", { method: "POST", body: "{" })).status,
  ).toBe(400);
  expect(await owner.query(api.automation.inbox)).toEqual([]);
  vi.stubEnv("CALLBACK_SECRET", "");
  expect((await post(t, "notify", good)).status).toBe(503);
});

test("the same signed receipt delivered twice produces one notification and stops retries", async () => {
  const { t, id, owner, borrower } = await sample();
  const request = signed("notify", id);
  for (const result of ["sent", "duplicate"]) {
    expect(await (await post(t, "notify", request)).json()).toEqual({ result });
  }
  const send = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(send.mock.calls.length).toBeLessThanOrEqual(1);
  expect(await owner.query(api.automation.inbox)).toHaveLength(1);
  expect(await borrower.query(api.automation.inbox)).toEqual([]);
});

test("overdue reads return only IDs, reminders deduplicate by UTC day and a return cancels delivery", async () => {
  const { t, loan, owner, borrower } = await sample();
  const list = async () =>
    (await post(t, "overdue", signed("overdue", "list"))).json();
  const remind = async (date = day()) =>
    (await post(t, "remind", signed("remind", date + "/" + loan))).json();
  await owner.mutation(api.loans.change, { id: loan, status: "approved" });
  vi.setSystemTime(Date.parse(day(1)));
  expect(await list()).toEqual({ date: day(), loans: [] });
  expect(await remind()).toEqual({ result: "skipped" });
  vi.setSystemTime(Date.parse(day(1)));
  expect(await list()).toEqual({ date: day(), loans: [loan] });
  expect(await remind(day(-1))).toEqual({ result: "invalid" });
  expect(await remind()).toEqual({ result: "sent" });
  expect(await remind()).toEqual({ result: "duplicate" });
  vi.setSystemTime(Date.parse(day(1)));
  expect(await remind()).toEqual({ result: "sent" });
  await owner.mutation(api.loans.change, { id: loan, status: "returned" });
  expect(await remind()).toEqual({ result: "skipped" });
  expect(await list()).toEqual({ date: day(), loans: [] });
  expect(
    (await borrower.query(api.automation.inbox)).map((e) => e.kind),
  ).toEqual(["reminder", "reminder"]);
  expect(await owner.query(api.automation.inbox)).toEqual([]);
});

test("an HTTP success without a receipt eventually fails and a late signed receipt recovers once", async () => {
  const { t, id, owner } = await sample();
  const send = vi.fn(
    async (_url: string, _options: RequestInit) =>
      new Response(null, { status: 204 }),
  );
  vi.stubGlobal("fetch", send);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(send).toHaveBeenCalledTimes(4);
  for (const [, options] of send.mock.calls) {
    const payload = JSON.parse(String(options.body));
    expect(payload).toEqual(signed("request", id, payload.time, outboundKey));
  }
  expect(error).toHaveBeenCalledWith("Delivery exhausted", id);
  const incoming = async () =>
    (
      await owner.query(api.loans.list, {
        view: "incoming",
        paginationOpts: { cursor: null, numItems: 5 },
      })
    ).page[0].events[0].state;
  expect(await incoming()).toBe("failed");
  expect(await owner.query(api.automation.inbox)).toEqual([]);
  const receipt = signed("notify", id);
  expect(await (await post(t, "notify", receipt)).json()).toEqual({
    result: "sent",
  });
  expect(await (await post(t, "notify", receipt)).json()).toEqual({
    result: "duplicate",
  });
  expect(await incoming()).toBe("sent");
  expect(await owner.query(api.automation.inbox)).toHaveLength(1);
});

test("if the scheduled network action is lost a separate receipt check retries it", async () => {
  const { t, id } = await sample();
  await t.run(async (ctx) => {
    const jobs = await ctx.db.system.query("_scheduled_functions").collect();
    const first = jobs.find((job) => job.name.includes("deliver"));
    await ctx.scheduler.cancel(first!._id);
  });
  const send = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);
  vi.spyOn(console, "error").mockImplementation(() => {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(send).toHaveBeenCalledTimes(3);
  expect((await t.run((ctx) => ctx.db.get("events", id)))?.state).toBe(
    "failed",
  );
});

test("a missed daily lookup alerts admins and a late authenticated run clears it", async () => {
  const t = testApp();
  vi.stubEnv("ADMIN_SUBJECTS", "admin");
  const admin = t.withIdentity({ subject: "admin" });
  const member = t.withIdentity({ subject: "member" });
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(member.query(api.automation.missedLookup)).rejects.toThrow(
    /Admin access/,
  );
  await expect(t.query(api.automation.missedLookup)).rejects.toThrow(/Sign in/);
  await t.mutation(internal.automation.checkDaily, {});
  expect(error).toHaveBeenCalledWith("Overdue lookup missing", day());
  expect(await admin.query(api.automation.missedLookup)).toEqual(day());
  await post(t, "overdue", signed("notify", "list"));
  expect(await admin.query(api.automation.missedLookup)).toEqual(day());
  await post(t, "overdue", signed("overdue", "list"));
  expect(await admin.query(api.automation.missedLookup)).toBeNull();
  await t.mutation(internal.automation.checkDaily, {});
  expect(error).toHaveBeenCalledTimes(1);
});

test("workflow throttling returns retry guidance and allows the next request after refill", async () => {
  const t = testApp();
  const client = t.withRequestMetadata({ ip: "192.0.2.10" });
  for (let i = 0; i < 300; i++)
    expect((await post(client, "notify", {})).status).toBe(401);
  const blocked = await post(client, "overdue", signed("overdue", "list"));
  expect(blocked.status).toBe(429);
  expect(blocked.headers.get("Retry-After")).toBe("1");
  vi.setSystemTime(Date.now() + 1000);
  expect(
    (await post(client, "overdue", signed("overdue", "list"))).status,
  ).toBe(200);
});
