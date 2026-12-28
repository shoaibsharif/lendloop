import { readFile } from "node:fs/promises";
import { importPKCS8, SignJWT } from "jose";
import { demoAccounts } from "@/lib/catalog";

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.NEXT_PUBLIC_LOCAL_DEMO !== "1" ||
    !origin ||
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin) ||
    new URL(origin).host !== req.headers.get("host") ||
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  ) {
    return new Response(null, { status: 404 });
  }
  const account = demoAccounts.find(
    (a) => a.subject === new URL(req.url).searchParams.get("account"),
  );
  if (!account) return new Response(null, { status: 400 });
  const key = await importPKCS8(
    await readFile(".local/demo.pem", "utf8"),
    "RS256",
  );
  const token = await new SignJWT({ name: account.name })
    .setProtectedHeader({ kid: "demo", alg: "RS256" })
    .setIssuer("https://local.lendloop.invalid")
    .setAudience("convex")
    .setSubject(account.subject)
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(key);
  return Response.json({ token }, { headers: { "Cache-Control": "no-store" } });
}
