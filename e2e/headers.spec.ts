import { expect, test } from "@playwright/test";

function scriptNonce(policy: string) {
  const nonce = /(?:^|;\s*)script-src [^;]*'nonce-([\w+/-]+={0,2})'/.exec(
    policy,
  )?.[1];
  expect(nonce).toBeTruthy();
  return nonce;
}

test("the demo loads Convex with a fresh script nonce on each document", async ({
  page,
}) => {
  const sockets: URL[] = [];
  page.on("websocket", (socket) => sockets.push(new URL(socket.url())));
  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);
  const headers = response!.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  for (const feature of ["camera", "microphone", "geolocation"]) {
    expect(headers["permissions-policy"]).toContain(`${feature}=()`);
  }
  expect(headers["strict-transport-security"]).toBeUndefined();
  expect(headers["x-powered-by"]).toBeUndefined();

  const policy = headers["content-security-policy"];
  const nonce = scriptNonce(policy);
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).toContain("object-src 'none'");
  expect(policy).toContain("base-uri 'none'");
  expect(policy).toContain("form-action 'self'");
  expect(policy).toContain("'strict-dynamic'");
  expect(policy).not.toMatch(/script-src [^;]*'unsafe-inline'/);

  await expect(page.getByText("Cordless drill")).toBeVisible();
  await page.getByRole("button", { name: "How it works" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const inlineNonces = await page.evaluate(() =>
    Array.from(document.scripts)
      .filter((script) => !script.src && script.textContent)
      .map((script) => script.nonce),
  );
  expect(new Set(inlineNonces)).toEqual(new Set([nonce]));

  const convex = sockets.find((socket) => socket.pathname.endsWith("/sync"));
  expect(convex).toBeDefined();
  const allowed = [
    "'self'",
    convex!.origin,
    convex!.origin.replace(/^ws/, "http"),
  ];
  const hmr = sockets.find((socket) => socket.pathname.startsWith("/_next/"));
  if (hmr) allowed.push(hmr.origin);
  else expect(policy).not.toContain("'unsafe-eval'");
  const connections = /connect-src ([^;]+)/.exec(policy)?.[1].split(/\s+/);
  expect(new Set(connections)).toEqual(new Set(allowed));

  const next = await page.request.get("/", {
    headers: { "x-nonce": "untrusted" },
  });
  expect(next.ok()).toBe(true);
  const nextNonce = scriptNonce(next.headers()["content-security-policy"]);
  expect(nextNonce).not.toBe(nonce);
  expect(nextNonce).not.toBe("untrusted");
  expect(await next.text()).toContain(`nonce="${nextNonce}"`);
});
