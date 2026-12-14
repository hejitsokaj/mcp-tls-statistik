import { defineConfig } from "vitest/config";

// Live tests talk to statistik.thueringen.de (max 1 request/s) — run explicitly
// with `npm run test:live`, never in CI/CI-like default runs.
export default defineConfig({
  test: {
    include: ["tests/live/**/*.test.ts"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
