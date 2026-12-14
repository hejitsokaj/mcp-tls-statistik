import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Live-Tests (Host-Kontakt) nur explizit via `npm run test:live`.
    exclude: ["tests/live/**", "node_modules/**"],
    environment: "node",
  },
});
