import fs from "fs";
import path from "path";
import { readPrefs } from "./browserPrefs";

// Profile খুললে প্রথম tab-এ যে local page দেখায় — DiceLogin brand, inline CSS
// (external CDN নেই, তাই proxy ধীর হলেও সাথে সাথে খোলে), light/dark নিজে থেকেই।
// It shows where the browser appears to be (IP and place), the profile (number, group, tags),
// its accounts (username and a live 2FA code) and its identity (browser, system, language, time zone).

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

const PLATFORM_NAMES: Record<string, string> = {
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  paypal: "PayPal",
  x: "X",
  twitter: "X (Twitter)",
  whatsapp: "WhatsApp",
  onlyfans: "OnlyFans",
  ebay: "eBay",
};

/** "facebook" → "Facebook", "tiktok" → "TikTok" */
export const platformName = (key: string) =>
  PLATFORM_NAMES[key.toLowerCase()] ?? (key ? key.charAt(0).toUpperCase() + key.slice(1) : "Account");

export type StartPagePlace = { ip?: string; country?: string; countryCode?: string; region?: string; city?: string; postal?: string };

export type StartPageProfile = {
  id: string;
  number?: number;
  name: string;
  remark?: string | null;
  browserType: string;
  browserVersion?: number;
  os: string;
  osVersion?: string;
  userAgent: string;
  proxy?: { type: string; host: string | null; port: number | null } | null;
  platforms?: { platformKey: string; username?: string | null; twoFAKey?: string | null }[];
  group?: { name: string } | null;
  tags?: string[];
  /** profile colour (browserPrefs.themeColor) — a bar on the card so people see which profile window this is */
  browserPrefs?: unknown;
};

/** What the launcher knows when the browser starts */
export type StartPageContext = {
  /** the browser version that really runs ("146.0.7680.153") */
  engineVersion?: string | null;
  /** where the proxy's exit IP is; without it the page asks an IP service itself */
  place?: StartPagePlace | null;
  timezone?: string | null;
  language?: string | null;
  startedAt?: Date;
};

/** A 2FA key as saved (spaces, lower case, or a whole otpauth:// link) → its base32 secret, or "" */
export const totpSecret = (raw: unknown) => {
  let s = typeof raw === "string" ? raw.trim() : "";
  if (/^otpauth:\/\//i.test(s)) {
    try {
      s = new URL(s).searchParams.get("secret") ?? "";
    } catch {
      s = "";
    }
  }
  s = s.replace(/[\s-]/g, "").replace(/=+$/, "").toUpperCase();
  return /^[A-Z2-7]{8,}$/.test(s) ? s : "";
};

/** True when the page holds 2FA keys — then the launcher removes the file once the browser has read it */
export const startPageHasSecrets = (profile: StartPageProfile) => (profile.platforms ?? []).some((p) => !!totpSecret(p.twoFAKey));

/** "Navasota, Texas, United States" */
export const placeText = (p: StartPagePlace | null | undefined) =>
  p ? [p.city, p.region, p.country || p.countryCode].filter((x, i, a) => x && a.indexOf(x) === i).join(", ") : "";

const pad2 = (n: number) => String(n).padStart(2, "0");
const stamp = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;

/** In the page: a 6-digit, 30-second 2FA code from a base32 key (RFC 6238), with the browser's own crypto */
export const TOTP_JS = `
  const base32 = (s) => {
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let bits = 0, value = 0;
    const out = [];
    for (const c of s) {
      value = (value << 5) | A.indexOf(c);
      bits += 5;
      if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
    }
    return new Uint8Array(out);
  };
  const keys = {};
  const totp = async (secret, step) => {
    if (!keys[secret]) keys[secret] = await crypto.subtle.importKey("raw", base32(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
    const msg = new ArrayBuffer(8);
    new DataView(msg).setUint32(4, step);
    new DataView(msg).setUint32(0, Math.floor(step / 4294967296));
    const h = new Uint8Array(await crypto.subtle.sign("HMAC", keys[secret], msg));
    const o = h[19] & 15;
    const n = (((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1000000;
    return String(n).padStart(6, "0");
  };
`;

// runs in the page: the IP when the launcher didn't look it up, the clock, live 2FA codes, copy buttons
const PAGE_SCRIPT = `
(() => {
  const data = JSON.parse(document.getElementById("dl-data").textContent);
  const $ = (id) => document.getElementById(id);

  // ── IP and place ──
  const showPlace = (p) => {
    if (!p || !p.ip) return false;
    $("ip").textContent = p.ip;
    $("ip-copy").dataset.copy = p.ip;
    $("ip-copy").hidden = false;
    $("place").textContent = [p.city, p.region, p.country].filter((x, i, a) => x && a.indexOf(x) === i).join(", ") || "Location unknown";
    if (p.postal) $("zip").textContent = p.postal;
    return true;
  };
  if (!showPlace(data.place)) {
    const services = [
      ["https://ipwho.is/", (j) => j.success !== false && { ip: j.ip, country: j.country, region: j.region, city: j.city, postal: j.postal }],
      ["https://ipapi.co/json/", (j) => !j.error && { ip: j.ip, country: j.country_name, region: j.region, city: j.city, postal: j.postal }],
    ];
    (async () => {
      for (const [url, read] of services) {
        try {
          const r = await fetch(url, { cache: "no-store" });
          if (showPlace(read(await r.json()))) return;
        } catch (e) {}
      }
      $("ip").textContent = "IP not found";
      $("place").textContent = "The IP services didn't answer";
    })();
  }

  // ── the profile's local time ──
  const tz = data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const clock = () => {
    try {
      $("clock").textContent = new Date().toLocaleString("sv-SE", { timeZone: tz, hour12: false });
    } catch (e) {}
  };
  $("tz").textContent = tz;
  $("lang").textContent = data.language || navigator.languages.join(", ") || navigator.language;
  clock();
  setInterval(clock, 1000);

  // ── 2FA codes (TOTP: 6 digits, 30 seconds) ──
  ${TOTP_JS}
  const codes = [...document.querySelectorAll("[data-totp]")];
  const tick = async () => {
    const now = Date.now() / 1000;
    const step = Math.floor(now / 30);
    const left = 30 - Math.floor(now % 30);
    for (const el of codes) {
      try {
        const code = await totp(el.dataset.totp, step);
        el.querySelector(".code").textContent = code.slice(0, 3) + " " + code.slice(3);
        el.querySelector(".copy").dataset.copy = code;
        el.querySelector(".left").textContent = left + "s";
      } catch (e) {
        el.querySelector(".code").textContent = "Invalid key";
      }
    }
  };
  if (codes.length) { tick(); setInterval(tick, 1000); }

  // ── copy buttons ──
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copy]");
    if (!b || !b.dataset.copy) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); } catch (err) {
      const t = document.createElement("textarea");
      t.value = b.dataset.copy; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
    }
    const was = b.textContent;
    b.textContent = "Copied";
    setTimeout(() => { b.textContent = was; }, 1200);
  });
})();
`;

export const getStartPageHtml = (profile: StartPageProfile, ctx: StartPageContext = {}): string => {
  const color = readPrefs(profile.browserPrefs)?.themeColor ?? null; // #rrggbb, checked
  const engine = profile.browserType === "firefox" ? "DiceFox" : "DiceCore";
  const version = ctx.engineVersion || String(profile.browserVersion ?? "");
  const place = ctx.place?.ip ? ctx.place : null;
  const number = typeof profile.number === "number" && profile.number > 0 ? profile.number : null;
  const tags = (profile.tags ?? []).filter(Boolean);
  const accounts = (profile.platforms ?? []).filter((p) => p.platformKey || p.username || p.twoFAKey);

  const row = (label: string, value: string, opts: { mono?: boolean; id?: string; html?: boolean } = {}) =>
    `<div class="row"><dt>${esc(label)}</dt><dd${opts.mono ? ' class="mono"' : ""}${opts.id ? ` id="${opts.id}"` : ""}>${opts.html ? value : esc(value)}</dd></div>`;

  const profileRows = [
    row("Profile No. / ID", `${number ? `<b>#${number}</b> <span class="sep">/</span> ` : ""}<span class="mono">${esc(profile.id)}</span>`, { html: true }),
    row("Name", profile.name || "Untitled profile"),
    row("Group", profile.group?.name || "No group"),
    row("Tags", tags.length ? tags.map((t) => `<span class="chip">${esc(t)}</span>`).join(" ") : "—", { html: !!tags.length }),
    row("Remark", profile.remark || "—"),
    row("Started", stamp(ctx.startedAt ?? new Date())),
  ];

  const accountBlocks = accounts.map((p) => {
    const secret = totpSecret(p.twoFAKey);
    return `<div class="account">
        <div class="acc-name">${esc(platformName(p.platformKey))}</div>
        <dl>
          ${row("Username", p.username || "—", { mono: !!p.username })}
          ${
            secret
              ? `<div class="row"><dt>2FA code</dt><dd class="totp" data-totp="${esc(secret)}"><span class="code mono">··· ···</span> <span class="left"></span> <button class="copy" type="button" data-copy="">Copy</button></dd></div>`
              : row("2FA code", "—")
          }
        </dl>
      </div>`;
  });

  const networkRows = [
    row(
      "Proxy",
      profile.proxy?.host ? `${String(profile.proxy.type).toUpperCase()} · ${profile.proxy.host}:${profile.proxy.port}` : "Direct connection (no proxy)",
    ),
    row("IP checked by", place ? "ipwho.is / ipapi.co (through the proxy)" : "ipwho.is / ipapi.co (from this page)"),
  ];

  const identityRows = [
    row("Browser", `${engine} ${version}`.trim()),
    row("Operating system", `${OS_LABEL[profile.os] ?? profile.os ?? ""} ${profile.osVersion ?? ""}`.trim()),
    row("Language", ctx.language || "…", { id: "lang" }),
    row("Time zone", ctx.timezone || "…", { id: "tz" }),
    row("Local time", "…", { id: "clock", mono: true }),
    row("ZIP code", place?.postal || "—", { id: "zip" }),
    row("User-Agent", profile.userAgent, { mono: true }),
  ];

  const data = {
    place: place ? { ip: place.ip, country: place.country || place.countryCode, region: place.region, city: place.city, postal: place.postal } : null,
    timezone: ctx.timezone || null,
    language: ctx.language || null,
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${color ? `<meta name="theme-color" content="${color}">` : ""}
<title>${number ? `#${number} · ` : ""}${esc(profile.name || "DiceLogin")} · DiceLogin</title>
${logoDataUri ? `<link rel="icon" href="${logoDataUri}">` : ""}
<style>
  :root { --bg:#f6f6f7; --card:#fff; --fg:#18181b; --muted:#71717a; --border:#e4e4e7; --primary:#e5000f; --soft:#fdeced; --pip:#d4d4d8; --row:#fafafa; color-scheme: light dark; }
  @media (prefers-color-scheme: dark) { :root { --bg:#0b0b0e; --card:#141417; --fg:#f4f4f5; --muted:#a1a1aa; --border:#27272d; --primary:#f0101e; --soft:rgba(240,16,30,.14); --pip:#26262c; --row:#18181c; } }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100vh; background:var(--bg); color:var(--fg); font:14px/1.5 "Segoe UI", system-ui, -apple-system, sans-serif;
         background-image: radial-gradient(var(--pip) 1.2px, transparent 1.3px); background-size: 22px 22px; }
  .wrap { max-width: 980px; margin: 0 auto; padding: 32px 20px 48px; }
  .brand { display:flex; align-items:center; gap:10px; font-weight:600; font-size:18px; margin-bottom:20px; }
  .brand img { height:30px; } .brand b { color:var(--primary); font-weight:600; }
  .brand .who { margin-left:auto; font-size:13px; font-weight:500; color:var(--muted); }
  .hero { position:relative; overflow:hidden; border-radius:16px; padding:28px 32px; color:#fff;
          background: linear-gradient(135deg, #b8000c 0%, #e5000f 55%, #ff4a55 100%); box-shadow: 0 10px 30px rgba(229,0,15,.18); }
  .hero::after { content:""; position:absolute; inset:auto -60px -90px auto; width:280px; height:280px; border-radius:50%; border:36px solid rgba(255,255,255,.08); }
  .hero .eyebrow { color:rgba(255,255,255,.8); }
  .ip { display:flex; align-items:center; gap:12px; margin-top:6px; font-size:34px; font-weight:700; letter-spacing:.01em; font-variant-numeric: tabular-nums; }
  .ip button { font-size:12px; font-weight:600; color:#fff; background:rgba(255,255,255,.16); border:1px solid rgba(255,255,255,.35); border-radius:8px; padding:4px 10px; cursor:pointer; }
  .ip button:hover { background:rgba(255,255,255,.26); }
  .place { margin-top:2px; font-size:16px; color:rgba(255,255,255,.92); }
  .badges { margin-top:14px; display:flex; gap:8px; flex-wrap:wrap; }
  .pill { display:inline-flex; align-items:center; gap:6px; padding:3px 10px; border-radius:999px; background:rgba(255,255,255,.16); font-size:12px; font-weight:600; }
  .pill.live::before { content:""; width:6px; height:6px; border-radius:50%; background:#4ade80; }
  .grid { display:grid; grid-template-columns: 1fr 1fr; gap:16px; margin-top:16px; }
  @media (max-width: 820px) { .grid { grid-template-columns: 1fr; } }
  .card { background:var(--card); border:1px solid var(--border); border-radius:14px; overflow:hidden; }
  .card.wide { grid-column: 1 / -1; }
  .card h2 { margin:0; padding:14px 20px; font-size:13px; font-weight:600; border-bottom:1px solid var(--border); display:flex; align-items:center; gap:8px; }
  .card h2::before { content:""; width:4px; height:14px; border-radius:2px; background:var(--primary); }
  .eyebrow { font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); font-weight:600; }
  dl { margin:0; }
  .row { display:grid; grid-template-columns: 150px 1fr; border-bottom:1px solid var(--border); }
  .row:last-child { border-bottom:0; }
  .row:nth-child(even) { background:var(--row); }
  dt, dd { margin:0; padding:10px 20px; }
  dt { color:var(--muted); padding-right:0; } dd { word-break: break-word; }
  .mono, .code { font-family: ui-monospace, Consolas, monospace; font-size:12.5px; }
  .sep { color:var(--muted); }
  .chip { display:inline-block; padding:1px 8px; margin:1px 0; border-radius:999px; background:var(--soft); color:var(--primary); font-size:12px; font-weight:600; }
  .accounts { display:grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
  .account { border-right:1px solid var(--border); border-bottom:1px solid var(--border); }
  .acc-name { padding:10px 20px 4px; font-weight:600; }
  .account .row { grid-template-columns: 110px 1fr; background:transparent; }
  .totp { display:flex; align-items:center; gap:8px; }
  .totp .code { font-size:16px; font-weight:700; letter-spacing:.04em; }
  .totp .left { color:var(--muted); font-size:12px; min-width:26px; }
  .copy { font-size:12px; border:1px solid var(--border); background:var(--card); color:var(--fg); border-radius:6px; padding:2px 8px; cursor:pointer; }
  .copy:hover { border-color:var(--primary); color:var(--primary); }
  .empty { padding:14px 20px; color:var(--muted); }
  .checks { margin-top:16px; display:flex; flex-wrap:wrap; gap:8px; align-items:center; color:var(--muted); font-size:13px; }
  .checks a { color:var(--fg); text-decoration:none; border:1px solid var(--border); background:var(--card); padding:6px 12px; border-radius:8px; }
  .checks a:hover { border-color:var(--primary); color:var(--primary); }
  ${color ? `.hero { background: linear-gradient(135deg, ${color} 0%, ${color}cc 100%); box-shadow:none; }` : ""}
</style>
</head>
<body>
  <div class="wrap">
    <div class="brand">${logoDataUri ? `<img src="${logoDataUri}" alt="">` : ""}<span>Dice<b>Login</b></span><span class="who">${number ? `#${number} · ` : ""}${esc(profile.name || "Untitled profile")}</span></div>

    <section class="hero">
      <div class="eyebrow">Sites see this browser at</div>
      <div class="ip"><span id="ip">${place ? esc(place.ip) : "Checking IP…"}</span><button id="ip-copy" type="button" data-copy="${place ? esc(place.ip) : ""}"${place ? "" : " hidden"}>Copy</button></div>
      <div class="place" id="place">${place ? esc(placeText(place) || "Location unknown") : "Finding the location…"}</div>
      <div class="badges"><span class="pill live">Running</span><span class="pill">${esc(engine)} ${esc(version)}</span><span class="pill">${esc(profile.proxy?.host ? `${String(profile.proxy.type).toUpperCase()} proxy` : "No proxy")}</span></div>
    </section>

    <div class="grid">
      <section class="card"><h2>Profile</h2><dl>${profileRows.join("")}</dl></section>
      <section class="card"><h2>Browser identity</h2><dl>${identityRows.join("")}</dl></section>
      <section class="card wide"><h2>Accounts</h2>${
        accountBlocks.length ? `<div class="accounts">${accountBlocks.join("")}</div>` : `<div class="empty">No accounts saved for this profile.</div>`
      }</section>
      <section class="card wide"><h2>Network</h2><dl>${networkRows.join("")}</dl></section>
    </div>

    <div class="checks">
      Check this profile:
      <a href="https://www.browserscan.net/" target="_blank" rel="noopener">BrowserScan</a>
      <a href="https://browserleaks.com/ip" target="_blank" rel="noopener">BrowserLeaks</a>
      <a href="https://pixelscan.net/" target="_blank" rel="noopener">Pixelscan</a>
      <a href="https://www.ip2location.com/" target="_blank" rel="noopener">IP2Location</a>
      <a href="https://whoer.net/" target="_blank" rel="noopener">Whoer</a>
    </div>
  </div>
  <script type="application/json" id="dl-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
  <script>${PAGE_SCRIPT}</script>
</body>
</html>`;
};
