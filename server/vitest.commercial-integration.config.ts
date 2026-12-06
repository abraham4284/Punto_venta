import { defineConfig } from "vitest/config";
import base from "./vitest.orders-integration.config.js";
// PREPARED / NOT RUN. Guarded loopback + exact test DB; no DDL/reset.
export default defineConfig({ ...base, test: { ...base.test, include: ["src/tests/integration/commercial/*.test.ts"] } });
