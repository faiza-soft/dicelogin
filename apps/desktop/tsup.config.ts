// import { defineConfig } from "tsup";

// export default defineConfig({
//   entry: ["electron/main.ts"],
//   format: ["cjs"],
//   outDir: "dist/electron",
//   clean: true,
//   dts: false,
// });



import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    main: "electron/main.ts",
    preload: "electron/preload.ts",  // ✅
  },
  outDir: "dist/electron",
  format: "cjs",
  clean: true,
  external: ["electron"],
});