// Installers — `npm run dist` builds for the system it runs on:
//   Windows → NSIS .exe · macOS → .dmg + .zip for Apple silicon and Intel (both, named on the command line —
//   a target given there drops the arch list in electron-builder.yml) · Linux → .AppImage + .deb
// (electron-builder can't make a signed Mac app on Windows or Linux, so each is built on its own system — see CI.)
//
// DICELOGIN_UPDATE_URL (e.g. https://downloads.example.com/dicelogin/) turns auto-update on: the app looks
// for latest.yml / latest-mac.yml / latest-linux.yml there. After a release, upload those files with the
// installers (docs/RELEASING.md). Without it the installers have no auto-update.
//
// macOS signing / notarization: set CSC_LINK + CSC_KEY_PASSWORD and APPLE_ID + APPLE_APP_SPECIFIC_PASSWORD +
// APPLE_TEAM_ID. Without them the Mac app is unsigned (fine for testing, not for customers).
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

// CI passes secrets that aren't set as empty strings; electron-builder would read an empty CSC_LINK as
// "this folder" and fail with "not a file", so empty values are removed
for (const name of ["CSC_LINK", "CSC_KEY_PASSWORD", "CSC_NAME", "WIN_CSC_LINK", "WIN_CSC_KEY_PASSWORD", "APPLE_ID", "APPLE_APP_SPECIFIC_PASSWORD", "APPLE_TEAM_ID"]) {
  if (process.env[name] !== undefined && !process.env[name].trim()) delete process.env[name];
}

const url = (process.env.DICELOGIN_UPDATE_URL ?? "").trim();
const target =
  process.platform === "win32" ? ["--win", "nsis"] : process.platform === "darwin" ? ["--mac", "dmg", "zip", "--arm64", "--x64"] : ["--linux", "AppImage", "deb"];
const args = [...target, "--publish", "never"];

if (url) {
  if (!/^https:\/\//i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(url)) {
    console.error("DICELOGIN_UPDATE_URL must be an https:// address (updates are downloaded from it).");
    process.exit(1);
  }
  args.push("-c.publish.provider=generic", `-c.publish.url=${url.endsWith("/") ? url : `${url}/`}`);
  console.log(`Auto-update: ${url}`);
} else {
  console.log("Auto-update: off (set DICELOGIN_UPDATE_URL to turn it on)");
}

if (process.platform === "darwin") {
  const signing = !!process.env.CSC_LINK || !!process.env.CSC_NAME;
  const notarizing = !!(process.env.APPLE_ID && process.env.APPLE_APP_SPECIFIC_PASSWORD && process.env.APPLE_TEAM_ID);
  if (!signing) {
    // don't pick a random certificate from this Mac's keychain
    process.env.CSC_IDENTITY_AUTO_DISCOVERY = "false";
    // Ad-hoc signature ("-"): building changes Electron's files, so without one Apple silicon Macs call the
    // app "damaged" and won't open it at all. Ad-hoc signed, it opens after Privacy & Security → Open Anyway.
    // (Hardened runtime needs a real certificate, so it's off here.)
    args.push("-c.mac.identity=-", "-c.mac.hardenedRuntime=false");
    console.log("macOS: ad-hoc signed, not notarized (set CSC_LINK / CSC_KEY_PASSWORD to sign with a Developer ID)");
  }
  args.push(`-c.mac.notarize=${signing && notarizing}`);
  console.log(`macOS notarization: ${signing && notarizing ? "on" : "off"}`);
}

// electron-builder's own CLI, run with this Node — not through npx: on the Windows runner npx began to look for
// it in the repository root ("Cannot find module …/electron-builder/cli.js")
const cli = createRequire(import.meta.url).resolve("electron-builder/cli.js");
const result = spawnSync(process.execPath, [cli, ...args], { stdio: "inherit" });
process.exit(result.status ?? 1);
