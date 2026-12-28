import type { Metadata } from "next";
import { headers } from "next/headers";
import { ClerkProvider } from "@clerk/nextjs";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "./styles.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "LendLoop • Neighborhood tool library",
  description: "Find a tool to borrow or share one with your neighbors.",
};

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Read on every request so Next renders fresh script nonces even without Clerk.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const content = (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
  return process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
    <ClerkProvider dynamic nonce={nonce}>
      {content}
    </ClerkProvider>
  ) : (
    content
  );
}
