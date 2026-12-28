/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import schema from "../convex/schema";
const modules = import.meta.glob("../convex/**/*.ts");
export function testApp() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  return t;
}
