import type { NextConfig } from "next";

const config: NextConfig = {
  // Preserve the loopback host in Clerk’s same-origin rewrite.
  skipProxyUrlNormalize: true,
  devIndicators: false,
  poweredByHeader: false,
  headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
    ];
  },
};
export default config;
