import { randomBytes } from "node:crypto";
import { clerkMiddleware } from "@clerk/nextjs/server";
import { parsePublishableKey } from "@clerk/shared/keys";
import { type NextRequest, NextResponse } from "next/server";

function httpOrigin(value: string) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || /[*,;]/.test(url.host)) {
    throw new Error("Expected a single HTTP or HTTPS origin");
  }
  return url.origin;
}

const development = process.env.NODE_ENV === "development";
const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const convex = convexUrl && httpOrigin(convexUrl);
const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const clerk =
  clerkKey &&
  httpOrigin(
    `https://${parsePublishableKey(clerkKey, { fatal: true }).frontendApi}`,
  );

function withBrowserPolicy(request: NextRequest) {
  const nonce = randomBytes(16).toString("base64");
  const scripts = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  const connections = ["'self'"];
  if (convex) connections.push(convex, convex.replace(/^http/, "ws"));
  if (development) {
    scripts.push("'unsafe-eval'");
    // Hot reload uses the browser's host, including its port.
    const host = request.headers.get("host") ?? request.nextUrl.host;
    const origin = httpOrigin(`${request.nextUrl.protocol}//${host}`);
    connections.push(origin.replace(/^http/, "ws"));
  }

  const challenges =
    "https://challenges.cloudflare.com https://*.protect.clerk.com";
  if (clerk) {
    scripts.push(clerk, challenges);
    connections.push(
      clerk,
      "https://*.protect.clerk.com:*",
      "https://img.clerk.com",
    );
  }

  const policy = [
    "default-src 'self'",
    `script-src ${scripts.join(" ")}`,
    // Next dev tools and Clerk's runtime CSS inject styles without nonces.
    `style-src 'self' ${development || clerk ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    `connect-src ${connections.join(" ")}`,
    `img-src 'self' data: blob:${clerk ? " https://img.clerk.com" : ""}`,
    "font-src 'self'",
    `worker-src 'self'${clerk ? " blob:" : ""}`,
    `frame-src ${clerk ? challenges : "'none'"}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  if (request.nextUrl.protocol === "https:") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000");
  }
  return response;
}

export default clerk
  ? clerkMiddleware((_auth, request) => withBrowserPolicy(request))
  : withBrowserPolicy;

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ico|woff2?)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
