import { defineConfig } from "vitest/config";
import base from "./vitest.orders-integration.config.js";
// Guarded loopback + exact test DB; operator authorization required. No DDL/reset.
export default defineConfig({ ...base, test: { ...base.test, include: ["src/tests/integration/commercial/*.test.ts"] } });
