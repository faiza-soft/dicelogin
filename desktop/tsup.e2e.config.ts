import { defineConfig } from "tsup";

// E2E test bundle (app-এ যায় না) — `npm run test:e2e`
export default defineConfig({
  entry: { "launcher.e2e": "e2e/launcher.e2e.ts", "phone.e2e": "e2e/phone.e2e.ts" },
  outDir: "dist-e2e",
  format: "cjs",
  clean: true,
  external: ["electron"],
});
