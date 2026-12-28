import { afterEach, expect, test, vi } from "vitest";

const issuer = "https://lendloop.example.invalid";
const demo = "https://local.lendloop.invalid";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

test("the Clerk deployment only accepts its configured issuer and convex audience", async () => {
  vi.stubEnv("CLERK_JWT_ISSUER_DOMAIN", issuer);
  vi.stubEnv("LOCAL_DEMO_JWKS", "unused");
  const { default: config } = await import("../convex/auth.config");
  expect(config.providers).toEqual([
    { domain: issuer, applicationID: "convex" },
  ]);
});

test("missing issuer fails configuration", async () => {
  vi.stubEnv("CLERK_JWT_ISSUER_DOMAIN", undefined);
  await expect(import("../convex/auth.config")).rejects.toThrow(
    /CLERK_JWT_ISSUER_DOMAIN/,
  );
});

test("hosted backends cannot opt into demo identities", async () => {
  vi.stubEnv("CLERK_JWT_ISSUER_DOMAIN", demo);
  vi.stubEnv("CONVEX_CLOUD_URL", "https://lendloop.example.invalid");
  vi.stubEnv("LOCAL_DEMO_JWKS", "unused");
  await expect(import("../convex/auth.config")).rejects.toThrow(
    /local Convex backend/,
  );
});
