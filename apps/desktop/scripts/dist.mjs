// Windows installer — `npm run dist`
// DICELOGIN_UPDATE_URL দিলে (যেমন https://downloads.example.com/dicelogin/) auto-update চালু:
// app ওই ঠিকানায় latest.yml খোঁজে। Release-এর পরে release/ থেকে latest.yml, installer .exe ও
// .blockmap সেখানে upload করতে হয় (docs/RELEASING.md)। না দিলে update ছাড়া installer।
import { spawnSync } from "node:child_process";

const url = (process.env.DICELOGIN_UPDATE_URL ?? "").trim();
const args = ["electron-builder", "--win", "nsis", "--publish", "never"];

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

const result = spawnSync("npx", args, { stdio: "inherit", shell: process.platform === "win32" });
process.exit(result.status ?? 1);
