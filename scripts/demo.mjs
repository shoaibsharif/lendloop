import { generateKeyPairSync, randomBytes } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  appendFileSync,
} from "node:fs";
import { parseEnv } from "node:util";
import { execFileSync } from "node:child_process";

const app = parseEnv(readFileSync(".env.local", "utf8"));
const url = new URL(app.NEXT_PUBLIC_CONVEX_URL);
const site = new URL(app.NEXT_PUBLIC_CONVEX_SITE_URL);
const local = (u) => ["127.0.0.1", "localhost"].includes(u.hostname);
if (
  !app.CONVEX_DEPLOYMENT?.startsWith("anonymous:") ||
  !local(url) ||
  !local(site) ||
  app.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
  process.env.CONVEX_DEPLOY_KEY ||
  process.env.CONVEX_SELF_HOSTED_URL ||
  process.env.CONVEX_DEPLOYMENT
) {
  throw Error(
    "Run demo setup only in a clean checkout with an anonymous local Convex backend.",
  );
}

mkdirSync(".local", { recursive: true });
const secret = () => randomBytes(32).toString("hex");
const save = (name, object) =>
  writeFileSync(
    name,
    Object.entries(object)
      .map(([k, v]) => k + "=" + v + "\n")
      .join(""),
    { mode: 0o600 },
  );
if (!existsSync(".local/demo.pem")) {
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  writeFileSync(
    ".local/demo.pem",
    pair.privateKey.export({ type: "pkcs8", format: "pem" }),
    { mode: 0o600 },
  );
  const jwks = JSON.stringify({
    keys: [
      {
        ...pair.publicKey.export({ format: "jwk" }),
        use: "sig",
        kid: "demo",
        alg: "RS256",
      },
    ],
  });
  const shared = { NOTIFY_SECRET: secret(), CALLBACK_SECRET: secret() };
  save(".local/convex.env", {
    ...shared,
    ADMIN_SUBJECTS: "demo-jo",
    CLERK_JWT_ISSUER_DOMAIN: "https://local.lendloop.invalid",
    LOCAL_DEMO_JWKS:
      "data:application/json;base64," + Buffer.from(jwks).toString("base64"),
    N8N_WEBHOOK_URL: "http://127.0.0.1:5678/webhook/lendloop-request",
  });
  save(".env.n8n", {
    ...shared,
    N8N_ENCRYPTION_KEY: secret(),
    CONVEX_SITE_URL: site.origin.replace(site.hostname, "host.docker.internal"),
  });
}
const run = (...args) =>
  execFileSync("convex", args, {
    stdio: "inherit",
    env: { ...process.env, CONVEX_AGENT_MODE: "anonymous" },
  });
run(
  "env",
  "set",
  "--from-file",
  ".local/convex.env",
  "--env-file",
  ".env.local",
);
if (!app.NEXT_PUBLIC_LOCAL_DEMO)
  appendFileSync(".env.local", "\nNEXT_PUBLIC_LOCAL_DEMO=1\n");
console.log(
  "Local keys configured. Once Convex reports ready, run npm run demo:seed.",
);
