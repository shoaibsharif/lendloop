import { test, expect } from "@playwright/test";
import { clerk, clerkSetup } from "@clerk/testing/playwright";
import { createClerkClient } from "@clerk/backend";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

test("a development Clerk session opens the member board without granting admin access", async ({
  page,
}) => {
  const env = parseEnv(readFileSync(".env.local", "utf8"));
  const secretKey = env.CLERK_SECRET_KEY;
  const publishableKey = env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (
    !publishableKey?.startsWith("pk_test_") ||
    !secretKey?.startsWith("sk_test_") ||
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(env.NEXT_PUBLIC_CONVEX_URL!)
  )
    throw Error("Run only with development Clerk and local Convex.");
  const backend = createClerkClient({ secretKey, publishableKey });
  expect((await backend.instance.get()).environmentType).toBe("development");
  process.env.CLERK_SECRET_KEY = secretKey;
  await clerkSetup({ secretKey, publishableKey, dotenv: false });
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && /Content Security Policy/i.test(msg.text()))
      violations.push(msg.type());
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Available tools" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign in to lend or borrow" }).click();
  await expect(page.locator(".cl-signIn-root")).toBeVisible();
  await page.keyboard.press("Escape");
  const emailAddress = "lendloop-" + randomUUID() + "+clerk_test@example.com";
  const user = await backend.users.createUser({
    emailAddress: [emailAddress],
    password: randomUUID() + "Aa!",
    firstName: "Sample",
    lastName: "Neighbor",
  });
  try {
    await clerk.signIn({ page, emailAddress });
    await expect(
      page.getByRole("heading", { name: "Tool board" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "My listings" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Audit log" })).toHaveCount(
      0,
    );
    await clerk.signOut({ page });
    await expect(
      page.getByRole("heading", { name: "Available tools" }),
    ).toBeVisible();
    expect(violations).toEqual([]);
  } finally {
    await backend.users.deleteUser(user.id);
  }
});
