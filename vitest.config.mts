import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    server: { deps: { inline: [/^@convex-dev\//] } },
    include: ["tests/**/*.test.ts"],
    environment: "edge-runtime",
  },
});
