import { defineConfig } from "vitest/config";
import base from "./vitest.storefront-catalog.config.js";

export default defineConfig({
  ...base,
  test: { ...base.test, include: [...base.test!.include!, "src/tests/unit/business-time.test.ts", "src/tests/unit/utc-pool.test.ts", "src/tests/unit/utc-secondary.test.ts", "src/tests/unit/utc-creation.test.ts"] },
});
