import { defineConfig } from "vitest/config";
import base from "./vitest.business-time.config.js";
export default defineConfig({ ...base, test: { ...base.test, setupFiles: [], include: [...base.test!.include!, "src/tests/unit/commercial-*.test.ts"] } });
