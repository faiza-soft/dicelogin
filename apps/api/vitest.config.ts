import { defineConfig } from "vitest/config";

// Unit test: database ছাড়া। Integration test (tests/integration): TEST_DATABASE_URL থাকলে চলে —
// কখনো আসল database-এ নয় (tests/setup.ts দেখে)।
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // Integration test একই database ভাগ করে — একটার পর একটা
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
