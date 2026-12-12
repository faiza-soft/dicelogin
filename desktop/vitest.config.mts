import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

// Unit test — browser / Electron / backend ছাড়া চলা logic (proxy parser, user-agent, cookie, Firefox setting),
// and React components clicked through in jsdom (*.test.tsx)
export default defineConfig({
  resolve: { alias: { "@": path.resolve(root, "src") } },
  test: {
    environment: "node",
    // .test.tsx: React components, in a simulated browser (jsdom) — each file says so in its first line
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "electron/**/*.test.ts"],
  },
});
