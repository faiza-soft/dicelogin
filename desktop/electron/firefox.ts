// DiceFox — stock Firefox, প্রতিটা profile-এর আলাদা Firefox profile folder।
// Firefox-এ command-line proxy / UA flag নেই, তাই সব setting user.js-এ (প্রতিবার খোলার আগে লেখা)।
// Imported cookie Firefox চালু হওয়ার আগে সরাসরি তার cookies.sqlite-এ লেখা হয়।
import { execFile, spawn, type ChildProcess } from "child_process";
import { closeGracefully, hostOs, killTree } from "./platform";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { readCookies } from "./cookies";
import { PAGE_CACHE_LIMIT_MB } from "./profileClean";

type FxProfile = {
  userAgent: string;
  fingerprint: { webrtc?: string; language?: string; customLanguage?: string } | null;
  cookie?: string | null;
};

/** Local proxy (proxy-chain) বা সরাসরি proxy — launcher.ts ঠিক করে দেয় */
export type FxProxy = { scheme: "http" | "socks5"; host: string; port: number } | null;

// ─── user.js ─────────────────────────────────────────────────

const pref = (name: string, value: string | number | boolean) =>
  `user_pref(${JSON.stringify(name)}, ${typeof value === "string" ? JSON.stringify(value) : String(value)});`;

export const buildUserJs = (profile: FxProfile, proxy: FxProxy) => {
  const lines: string[] = [
    "// DiceLogin এই file প্রতিবার profile খোলার আগে নতুন করে লেখে — হাতে বদলালে মুছে যাবে।",
    // প্রথমবারের welcome / default-browser / telemetry বন্ধ
    pref("browser.shell.checkDefaultBrowser", false),
    pref("browser.aboutwelcome.enabled", false),
    pref("browser.startup.homepage_override.mstone", "ignore"),
    pref("startup.homepage_welcome_url", ""),
    pref("startup.homepage_welcome_url.additional", ""),
    pref("browser.startup.firstrunSkipsHomepage", true),
    pref("trailhead.firstrun.didSeeAboutWelcome", true),
    pref("datareporting.policy.dataSubmissionPolicyBypassNotification", true),
    pref("datareporting.healthreport.uploadEnabled", false),
    pref("toolkit.telemetry.reportingpolicy.firstRun", false),
    pref("browser.tabs.warnOnClose", false),
    pref("browser.warnOnQuit", false),
    // DiceLogin নিজে বন্ধ করলে "Restore session?" জিজ্ঞাসা না করা
    pref("browser.sessionstore.resume_from_crash", false),
    // Extension center: profile-এর extensions/ folder-এ রাখা signed add-on চালু অবস্থায়
    pref("extensions.autoDisableScopes", 0),
    pref("extensions.enabledScopes", 15),
    // a fixed size for the pages' files (in KB); Firefox would choose up to 1 GB by the free disk space
    pref("browser.cache.disk.smart_size.enabled", false),
    pref("browser.cache.disk.capacity", PAGE_CACHE_LIMIT_MB * 1024),
  ];

  if (profile.userAgent) lines.push(pref("general.useragent.override", profile.userAgent));

  // Proxy — fail-closed: proxy কাজ না করলে সরাসরি internet-এ যায় না
  if (proxy) {
    lines.push(pref("network.proxy.type", 1), pref("network.proxy.failover_direct", false), pref("network.proxy.no_proxies_on", ""));
    lines.push(pref("network.proxy.allow_hijacking_localhost", true));
    // no DNS-over-HTTPS and no DNS prefetch of its own — names go through the proxy
    lines.push(pref("network.trr.mode", 5), pref("network.dns.disablePrefetch", true), pref("network.predictor.enabled", false));
    if (proxy.scheme === "socks5") {
      lines.push(
        pref("network.proxy.socks", proxy.host),
        pref("network.proxy.socks_port", proxy.port),
        pref("network.proxy.socks_version", 5),
        pref("network.proxy.socks_remote_dns", true), // DNS-ও proxy দিয়ে
      );
    } else {
      lines.push(
        pref("network.proxy.http", proxy.host),
        pref("network.proxy.http_port", proxy.port),
        pref("network.proxy.ssl", proxy.host),
        pref("network.proxy.ssl_port", proxy.port),
        pref("network.proxy.share_proxy_settings", true),
      );
    }
  } else {
    lines.push(pref("network.proxy.type", 0));
  }

  // WebRTC (New profile → Privacy)
  const webrtc = profile.fingerprint?.webrtc;
  if (webrtc === "protect") {
    lines.push(
      pref("media.peerconnection.ice.proxy_only_if_behind_proxy", true),
      pref("media.peerconnection.ice.default_address_only", true),
      pref("media.peerconnection.ice.no_host", true),
    );
  } else if (webrtc === "public_only") {
    lines.push(pref("media.peerconnection.ice.default_address_only", true), pref("media.peerconnection.ice.no_host", true));
  }

  // ভাষা — sites যা দেখে (navigator.language, Accept-Language)
  const lang = String(profile.fingerprint?.customLanguage ?? "");
  if (profile.fingerprint?.language === "custom" && /^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/.test(lang)) {
    const base = lang.split("-")[0];
    lines.push(pref("intl.accept_languages", base === lang ? lang : `${lang}, ${base}`));
  }

  return lines.join("\n") + "\n";
};

// ─── cookies.sqlite ──────────────────────────────────────────

type Sqlite = {
  DatabaseSync: new (file: string) => {
    prepare: (sql: string) => { get: (...a: unknown[]) => unknown; all: (...a: unknown[]) => unknown[]; run: (...a: unknown[]) => unknown };
    exec: (sql: string) => void;
    close: () => void;
  };
};

// bundler-এর হাত এড়াতে getBuiltinModule (Electron-এর Node 24-এ আছে)
export const sqlite = () => {
  const getBuiltin = (process as unknown as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule;
  const mod = getBuiltin?.("node:sqlite") as Sqlite | undefined;
  if (!mod) throw new Error("This version of DiceLogin can't write Firefox cookies.");
  return mod;
};

const markerFile = (dir: string) => path.join(dir, ".dicelogin-cookies");
const hashOf = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");

export const fxCookiesPending = (dir: string, raw: unknown) => {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    return fs.readFileSync(markerFile(dir), "utf8").trim() !== hashOf(raw);
  } catch {
    return true;
  }
};

/** নতুন profile-এ cookies.sqlite থাকে না — Firefox-কে দিয়েই তার নিজের schema-য় বানানো */
const bootstrapProfile = (firefox: string, dir: string) =>
  new Promise<void>((resolve) => {
    const proc = spawn(firefox, ["-headless", "-no-remote", "-wait-for-browser", "-profile", dir, "about:blank"], {
      stdio: "ignore",
    });
    const db = path.join(dir, "cookies.sqlite");
    const started = Date.now();
    const tick = setInterval(() => {
      if (fs.existsSync(db) || Date.now() - started > 20000) {
        clearInterval(tick);
        // no window to close, so it's stopped; then wait until it has really exited (macOS / Linux keep the
        // database locked until then) before DiceLogin writes the cookies
        setTimeout(() => {
          if (proc.exitCode !== null || !proc.pid) return resolve();
          const giveUp = setTimeout(resolve, 10000);
          proc.once("exit", () => {
            clearTimeout(giveUp);
            setTimeout(resolve, 300);
          });
          killTree(proc.pid);
        }, 1500);
      }
    }, 250);
    proc.once("error", () => {
      clearInterval(tick);
      resolve();
    });
  });

// Firefox SameSite: 0 None, 1 Lax, 2 Strict, 256 = দেওয়া নেই
const SAME_SITE = { None: 0, Lax: 1, Strict: 2 } as const;

const writeCookies = async (firefox: string, dir: string, raw: string, opts: { replaceAll?: boolean } = {}) => {
  const cookies = readCookies(raw);
  const dbFile = path.join(dir, "cookies.sqlite");
  if (!fs.existsSync(dbFile)) await bootstrapProfile(firefox, dir);
  if (!fs.existsSync(dbFile)) throw new Error("Firefox did not create its cookie store.");

  const { DatabaseSync } = sqlite();
  const db = new DatabaseSync(dbFile);
  try {
    const version = Number((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version);
    const columns = new Set((db.prepare("PRAGMA table_info(moz_cookies)").all() as { name: string }[]).map((c) => c.name));
    if (!columns.has("name") || !columns.has("expiry")) throw new Error("Unknown Firefox cookie store.");
    // Schema 17 (Firefox 160-এ যাচাই করা): expiry millisecond; তার আগের version-এ second
    const expiryMs = version >= 17;
    const nowUs = Date.now() * 1000;
    const farFuture = Math.floor(Date.now() / 1000) + 400 * 24 * 3600; // session cookie → ৪০০ দিন (Firefox restart-এ যেন না হারায়)

    const row = (c: ReturnType<typeof readCookies>[number]) => {
      const expSec = typeof c.expires === "number" && c.expires > 0 ? c.expires : farFuture;
      const values: Record<string, string | number> = {
        originAttributes: "",
        name: c.name,
        value: c.value,
        host: c.hostOnly ? c.domain : `.${c.domain}`,
        path: c.path,
        expiry: expiryMs ? expSec * 1000 : expSec,
        lastAccessed: nowUs,
        creationTime: nowUs,
        isSecure: c.secure ? 1 : 0,
        isHttpOnly: c.httpOnly ? 1 : 0,
        inBrowserElement: 0,
        sameSite: c.sameSite ? SAME_SITE[c.sameSite] : 256,
        rawSameSite: c.sameSite ? SAME_SITE[c.sameSite] : 0,
        schemeMap: c.secure ? 2 : 3, // bit: 1 http, 2 https
        isPartitionedAttributeSet: 0,
        updateTime: nowUs,
      };
      return Object.fromEntries(Object.entries(values).filter(([k]) => columns.has(k)));
    };

    db.exec("BEGIN");
    try {
      if (opts.replaceAll) db.exec("DELETE FROM moz_cookies");
      for (const c of cookies) {
        const r = row(c);
        const keys = Object.keys(r);
        db.prepare(
          `INSERT OR REPLACE INTO moz_cookies (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`,
        ).run(...keys.map((k) => r[k]));
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  } finally {
    db.close();
  }
  fs.writeFileSync(markerFile(dir), hashOf(raw), "utf8");
  return cookies.length;
};

/** Cookie editor: the profile’s whole cookie list becomes `raw` (profile must be closed) */
export const replaceFirefoxCookies = (firefox: string, dir: string, raw: string) => writeCookies(firefox, dir, raw, { replaceAll: true });

const SAME_SITE_NAME: Record<number, "None" | "Lax" | "Strict"> = { 0: "None", 1: "Lax", 2: "Strict" };

/** All cookies of a DiceFox profile — read from a copy, so it works while Firefox runs */
export const readFirefoxCookies = (dir: string) => {
  const dbFile = path.join(dir, "cookies.sqlite");
  if (!fs.existsSync(dbFile)) return [];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dl-fxc-"));
  try {
    for (const ext of ["", "-wal"]) if (fs.existsSync(dbFile + ext)) fs.copyFileSync(dbFile + ext, path.join(tmp, "cookies.sqlite" + ext));
    const { DatabaseSync } = sqlite();
    const db = new DatabaseSync(path.join(tmp, "cookies.sqlite"));
    try {
      const version = Number((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version);
      const rows = db.prepare("SELECT name, value, host, path, expiry, isSecure, isHttpOnly, sameSite FROM moz_cookies").all() as {
        name: string; value: string; host: string; path: string; expiry: number; isSecure: number; isHttpOnly: number; sameSite: number;
      }[];
      return rows.map((r) => ({
        name: r.name,
        value: r.value,
        domain: r.host.startsWith(".") ? r.host.slice(1) : r.host,
        hostOnly: !r.host.startsWith("."),
        path: r.path || "/",
        secure: !!r.isSecure,
        httpOnly: !!r.isHttpOnly,
        ...(SAME_SITE_NAME[r.sameSite] ? { sameSite: SAME_SITE_NAME[r.sameSite] } : {}),
        expires: Math.round(version >= 17 ? Number(r.expiry) / 1000 : Number(r.expiry)),
      }));
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
};

// ─── launch / stop ───────────────────────────────────────────

/** Firefox চালু করে; ফেরত দেয় process (exit = browser বন্ধ) */
export const launchFirefox = async (
  firefox: string,
  dir: string,
  profile: FxProfile,
  proxy: FxProxy,
  urls: string[],
  extraPrefs: [string, string | number | boolean][] = [],
  extraArgs: string[] = [],
  /** added to Firefox's environment (the stealth engine's identity) */
  env?: Record<string, string>,
): Promise<ChildProcess> => {
  fs.mkdirSync(dir, { recursive: true });

  if (fxCookiesPending(dir, profile.cookie)) {
    try {
      await writeCookies(firefox, dir, String(profile.cookie));
    } catch (err) {
      throw new Error(`The imported cookies could not be added: ${(err as Error).message}`);
    }
  }

  // extraPrefs (location, language matched to the proxy) come last, so they win
  const extra = extraPrefs.map(([k, v]) => pref(k, v)).join("\n");
  fs.writeFileSync(path.join(dir, "user.js"), buildUserJs(profile, proxy) + (extra ? `${extra}\n` : ""), "utf-8");

  // -wait-for-browser: Windows launcher process আসল browser বন্ধ হওয়া পর্যন্ত থাকে,
  // তাই 'exit' মানেই user Firefox বন্ধ করেছে
  return new Promise<ChildProcess>((resolve, reject) => {
    const proc = spawn(firefox, ["-no-remote", "-wait-for-browser", ...extraArgs, "-profile", dir, ...urls], {
      stdio: "ignore",
      ...(env ? { env: { ...process.env, ...env } } : {}),
    });
    proc.once("error", (err) => reject(new Error(`Firefox could not start: ${err.message}`)));
    proc.once("spawn", () => resolve(proc));
  });
};

/** Windows: the launcher process's child is the real Firefox browser process */
const browserPid = (launcherPid: number) =>
  new Promise<string | null>((resolve) =>
    hostOs() !== "windows"
      ? resolve(null)
      : execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", `(Get-CimInstance Win32_Process -Filter "ParentProcessId=${launcherPid}").ProcessId`],
      { windowsHide: true, timeout: 5000 },
      (err, out) => resolve(err ? null : (String(out).trim().split(/\s+/).find((p) => /^\d+$/.test(p)) ?? null)),
    ),
  );

/**
 * ঠিকমতো বন্ধ: শুধু browser process-এর window-কে close সংকেত (taskkill, /F ও /T ছাড়া) —
 * Firefox session ও cookie লিখে বন্ধ হয় (~০.৫ সেকেন্ড)। পুরো tree-তে পাঠালে helper process
 * আগে মরে আর browser crash ভাবে। ৮ সেকেন্ডে না হলে জোর করে।
 */
export const stopFirefox = async (proc: ChildProcess) => {
  if (!proc.pid) {
    proc.kill();
    return;
  }
  closeGracefully(proc, await browserPid(proc.pid));
};
