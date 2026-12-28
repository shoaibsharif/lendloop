import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:net";
import assert from "node:assert/strict";
const slot = createServer().listen(0, "127.0.0.1");
await once(slot, "listening");
const port = slot.address().port;
slot.close();
await once(slot, "close");
const origin = "http://127.0.0.1:" + port;
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  {
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, NEXT_PUBLIC_LOCAL_DEMO: "1" },
  },
);
try {
  let root;
  for (let i = 0; i < 60; i++) {
    try {
      root = await fetch(origin, { signal: AbortSignal.timeout(5000) });
      break;
    } catch (error) {
      if (error.cause?.code !== "ECONNREFUSED" || server.exitCode !== null)
        throw error;
      await delay(100);
    }
  }
  assert.equal(root?.status, 200);
  const policy = root.headers.get("content-security-policy");
  const nonce = policy?.match(/script-src [^;]*'nonce-([^']+)'/)?.[1];
  assert.ok(nonce);
  assert.ok(!policy.includes("'unsafe-eval'"));
  assert.ok(!/script-src [^;]*'unsafe-inline'/.test(policy));
  assert.ok((await root.text()).includes('nonce="' + nonce + '"'));
  const fresh = await fetch(origin, { headers: { "x-nonce": "untrusted" } });
  const nextPolicy = fresh.headers.get("content-security-policy");
  assert.ok(
    nextPolicy &&
      !nextPolicy.includes(nonce) &&
      !nextPolicy.includes("untrusted"),
  );
  const response = await fetch(origin + "/api/demo?account=demo-jo", {
    method: "POST",
    headers: { origin },
  });
  assert.equal(response.status, 404);
  console.log(
    "Production headers and script nonces verified. The demo endpoint returned 404.",
  );
} finally {
  if (server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill("SIGTERM");
    const timeout = setTimeout(() => server.kill("SIGKILL"), 3000);
    await exited;
    clearTimeout(timeout);
  }
}
