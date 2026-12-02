import fs from "fs";
import path from "path";
import { readPrefs } from "./browserPrefs";

// Profile খুললে প্রথম tab-এ যে local page দেখায় — DiceLogin brand, inline CSS
// (external CDN নেই, তাই proxy ধীর হলেও সাথে সাথে খোলে), light/dark নিজে থেকেই।

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

let logoDataUri = "";
// Electron: dist/electron থেকে electron/assets/icon.png
try {
  const file = path.join(__dirname, "../../electron/assets/icon.png");
  logoDataUri = `data:image/png;base64,${fs.readFileSync(file).toString("base64")}`;
} catch {
  logoDataUri = "";
}

const OS_LABEL: Record<string, string> = {
  windows: "Windows",
  mac: "macOS",
  linux: "Linux",
  android: "Android",
  ios: "iOS",
};

type StartPageProfile = {
  id: string;
  name: string;
  remark?: string | null;
  browserType: string;
  browserVersion?: number;
  os: string;
  osVersion?: string;
  userAgent: string;
  proxy?: { type: string; host: string | null; port: number | null } | null;
  platforms?: { platformKey: string }[];
  /** profile colour (browserPrefs.themeColor) — a bar on the card so people see which profile window this is */
  browserPrefs?: unknown;
};

export const getStartPageHtml = (profile: StartPageProfile): string => {
  const color = readPrefs(profile.browserPrefs)?.themeColor ?? null; // #rrggbb, checked
  const rows: [string, string][] = [
    ["Profile", profile.name || "Untitled profile"],
    ["Profile ID", profile.id],
    [
      "Browser",
      profile.browserType === "firefox"
        ? `DiceFox ${profile.browserVersion ?? ""} (Firefox engine)`
        : `DiceCore ${profile.browserVersion ?? ""} (Chromium engine)`,
    ],
    ["Operating system", `${OS_LABEL[profile.os] ?? profile.os ?? ""} ${profile.osVersion ?? ""}`],
    [
      "Proxy",
      profile.proxy?.host ? `${String(profile.proxy.type).toUpperCase()} · ${profile.proxy.host}:${profile.proxy.port}` : "Direct connection",
    ],
    ["Platforms", (profile.platforms ?? []).map((p) => p.platformKey).filter(Boolean).join(", ") || "—"],
    ["Remark", profile.remark || "—"],
    ["Started", new Date().toLocaleString()],
  ];

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${color ? `<meta name="theme-color" content="${color}">` : ""}
<title>${esc(profile.name || "DiceLogin")} · DiceLogin</title>
<style>
  :root { --bg:#f6f6f7; --card:#fff; --fg:#18181b; --muted:#71717a; --border:#e4e4e7; --primary:#e5000f; --soft:#fdeced; --pip:#d4d4d8; color-scheme: light dark; }
  @media (prefers-color-scheme: dark) { :root { --bg:#0b0b0e; --card:#141417; --fg:#f4f4f5; --muted:#a1a1aa; --border:#27272d; --primary:#f0101e; --soft:rgba(240,16,30,.14); --pip:#26262c; } }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100vh; background:var(--bg); color:var(--fg); font:14px/1.5 "Segoe UI", system-ui, -apple-system, sans-serif;
         background-image: radial-gradient(var(--pip) 1.2px, transparent 1.3px); background-size: 22px 22px; }
  .wrap { max-width: 760px; margin: 0 auto; padding: 48px 20px; }
  .brand { display:flex; align-items:center; gap:10px; font-weight:600; font-size:18px; margin-bottom:28px; }
  .brand img { height:32px; } .brand b { color:var(--primary); font-weight:600; }
  .card { background:var(--card); border:1px solid var(--border); border-radius:12px; overflow:hidden; }
  .hero { padding:28px; border-bottom:1px solid var(--border); }
  .eyebrow { font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); font-weight:600; }
  .name { font-size:26px; font-weight:600; margin:6px 0 0; }
  .badge { display:inline-flex; align-items:center; gap:6px; margin-top:12px; padding:4px 10px; border-radius:999px; background:var(--soft); color:var(--primary); font-size:12px; font-weight:600; }
  .badge::before { content:""; width:6px; height:6px; border-radius:50%; background:currentColor; }
  dl { margin:0; display:grid; grid-template-columns: 170px 1fr; }
  dt, dd { margin:0; padding:12px 28px; border-bottom:1px solid var(--border); }
  dt { color:var(--muted); padding-right:0; } dd { word-break: break-all; }
  dl > :nth-last-child(-n+2) { border-bottom:0; }
  .mono { font-family: ui-monospace, Consolas, monospace; font-size:12px; }
  .checks { margin-top:20px; display:flex; flex-wrap:wrap; gap:8px; align-items:center; color:var(--muted); font-size:13px; }
  .checks a { color:var(--fg); text-decoration:none; border:1px solid var(--border); background:var(--card); padding:6px 12px; border-radius:8px; }
  .checks a:hover { border-color:var(--primary); color:var(--primary); }
  .ua { padding:16px 28px; border-top:1px solid var(--border); }
  ${color ? `.card { border-top:6px solid ${color}; } .badge { background:${color}22; color:${color}; }` : ""}
</style>
</head>
<body>
  <div class="wrap">
    <div class="brand">${logoDataUri ? `<img src="${logoDataUri}" alt="">` : ""}<span>Dice<b>Login</b></span></div>
    <div class="card">
      <div class="hero">
        <div class="eyebrow">Browser profile</div>
        <h1 class="name">${esc(profile.name || "Untitled profile")}</h1>
        <span class="badge">Running</span>
      </div>
      <dl>
        ${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd${k === "Profile ID" ? ' class="mono"' : ""}>${esc(v)}</dd>`).join("\n        ")}
      </dl>
      <div class="ua"><div class="eyebrow">User-Agent</div><div class="mono" style="margin-top:6px">${esc(profile.userAgent)}</div></div>
    </div>
    <div class="checks">
      Check this profile:
      <a href="https://browserleaks.com/ip" target="_blank" rel="noopener">IP &amp; WebRTC</a>
      <a href="https://browserleaks.com/javascript" target="_blank" rel="noopener">Browser details</a>
      <a href="https://www.whatismybrowser.com/" target="_blank" rel="noopener">User-Agent</a>
    </div>
  </div>
</body>
</html>`;
};
