import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    LOCAL_DEMO_JWKS: v.optional(v.string()),
    ADMIN_SUBJECTS: v.optional(v.string()),
    N8N_WEBHOOK_URL: v.optional(v.string()),
    NOTIFY_SECRET: v.optional(v.string()),
    CALLBACK_SECRET: v.optional(v.string()),
  },
});

app.use(rateLimiter);
export default app;
