import { expect, test } from "@playwright/test";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { day } from "../lib/catalog";

const origin =
  "http://127.0.0.1:" + Number(process.env.LENDLOOP_APP_PORT ?? 3000);
const webhookURL =
  "http://127.0.0.1:" +
  Number(process.env.LENDLOOP_N8N_PORT ?? 5678) +
  "/webhook/lendloop-request";

async function client(account: string) {
  const local = parseEnv(readFileSync(".env.local", "utf8"));
  const url = new URL(local.NEXT_PUBLIC_CONVEX_URL!);
  if (
    !local.CONVEX_DEPLOYMENT?.startsWith("anonymous:") ||
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    local.NEXT_PUBLIC_LOCAL_DEMO !== "1" ||
    local.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  )
    throw Error("Requires a local demo deployment.");
  const response = await fetch(origin + "/api/demo?account=" + account, {
    method: "POST",
    headers: { origin },
    redirect: "error",
  });
  expect(response.status).toBe(200);
  const convex = new ConvexHttpClient(url.origin, { logger: false });
  convex.setAuth((await response.json()).token);
  return convex;
}

test("parallel Convex clients cannot double-book a listing and admin removal is audited", async () => {
  const [owner, otherSession, borrower, admin] = await Promise.all(
    ["demo-sam", "demo-sam", "demo-maya", "demo-jo"].map(client),
  );
  const paginationOpts = { cursor: null, numItems: 24 };
  const name = "Booking check " + Date.now();
  const tool = await owner.mutation(api.tools.save, {
    name,
    category: "Hand tools",
    condition: "Good",
    description: "Temporary test listing.",
  });
  try {
    await expect(
      borrower.query(api.audit.list, { paginationOpts }),
    ).rejects.toThrow(/Admin access/);
    const dates = { tool, start: day(), end: day(2) };
    const first = await borrower.mutation(api.loans.request, dates);
    const second = await admin.mutation(api.loans.request, dates);
    const attempts = await Promise.allSettled([
      owner.mutation(api.loans.change, { id: first, status: "approved" }),
      otherSession.mutation(api.loans.change, {
        id: second,
        status: "approved",
      }),
    ]);
    expect(attempts.map((a) => a.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    const rows = (
      await owner.query(api.loans.list, { view: "incoming", paginationOpts })
    ).page.filter((l) => l.tool === tool);
    expect(rows.map((l) => l.status).sort()).toEqual(["approved", "pending"]);
    const winner = rows.find((l) => l.status === "approved")!;
    await owner.mutation(api.loans.change, {
      id: winner._id,
      status: "returned",
    });
  } finally {
    await admin.mutation(api.tools.remove, { id: tool });
  }
  const log = await admin.query(api.audit.list, { paginationOpts });
  expect(
    log.page.filter((e) => e.target === name && e.kind === "removed"),
  ).toHaveLength(1);
});

test("n8n rejects stale and tampered events, then safely replays a delivered notification", async () => {
  const owner = await client("demo-sam");
  const borrower = await client("demo-maya");
  const name = "Webhook check " + Date.now();
  const tool = await owner.mutation(api.tools.save, {
    name,
    category: "Hand tools",
    condition: "Good",
    description: "Temporary notification test.",
  });
  try {
    await borrower.mutation(api.loans.request, {
      tool,
      start: day(),
      end: day(1),
    });
    await expect
      .poll(async () =>
        (await owner.query(api.automation.inbox)).some((e) => e.name === name),
      )
      .toBe(true);
  } finally {
    await owner.mutation(api.tools.remove, { id: tool });
  }
  const sent = await owner.query(api.automation.inbox);
  const { NOTIFY_SECRET } = parseEnv(readFileSync(".env.n8n", "utf8"));
  const data = sent.find((e) => e.name === name)!.id;
  function envelope(time: number) {
    const signature = createHmac("sha256", NOTIFY_SECRET!)
      .update(time + ".request." + data)
      .digest("hex");
    return { data, time, signature };
  }
  async function webhook(body: ReturnType<typeof envelope>) {
    return fetch(webhookURL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
    });
  }
  const good = envelope(Date.now());
  const bad = {
    ...good,
    signature:
      (good.signature.startsWith("0") ? "1" : "0") + good.signature.slice(1),
  };
  expect((await webhook(bad)).ok).toBe(false);
  expect((await webhook(envelope(Date.now() - 360000))).ok).toBe(false);
  const replay = await webhook(good);
  expect(replay.ok).toBe(true);
  expect(await replay.json()).toMatchObject({ result: "duplicate" });
  expect(
    (await owner.query(api.automation.inbox)).filter(
      (item) => item.id === data,
    ),
  ).toHaveLength(1);
});
