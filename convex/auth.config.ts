import type { AuthConfig } from "convex/server";
import { env } from "./_generated/server";

const issuer = env.CLERK_JWT_ISSUER_DOMAIN;
if (!issuer)
  throw new Error("Set CLERK_JWT_ISSUER_DOMAIN on the Convex deployment.");

function provider(domain: string): AuthConfig["providers"][number] {
  if (domain !== "https://local.lendloop.invalid") {
    return { domain, applicationID: "convex" };
  }

  if (
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(env.CONVEX_CLOUD_URL) ||
    !env.LOCAL_DEMO_JWKS
  ) {
    throw new Error(
      "Demo identities require a local Convex backend and demo keys.",
    );
  }
  return {
    type: "customJwt",
    issuer: domain,
    applicationID: "convex",
    algorithm: "RS256",
    jwks: env.LOCAL_DEMO_JWKS,
  };
}

export default { providers: [provider(issuer)] } satisfies AuthConfig;
