// Profile browser launcher — user-এর নিজের PC-তে Chrome চালায় (আগে backend server-এ চলত)।
// Renderer profile-এর তথ্য (GET /api/profiles/:id) পাঠায়; এখানে সব মান যাচাই করে spawn করা হয়।
import net from "net";
import { hostOs, killTree } from "./platform";
import { webrtcArgs } from "./webrtc";
import { engineSwitches, lastChromeMajor, planEngine, writeChromeFixedFont } from "./ownEngine";
import { firefoxProtectionPrefs, protectionScript, readProtection } from "./protection";
import { applyChromePrefs, applyFirefoxPrefs, readPrefs } from "./browserPrefs";
import { app, ipcMain, BrowserWindow, screen, type IpcMainInvokeEvent } from "electron";
import { isTrustedSender } from "./origins";
import { recordAppError } from "./errorLog";
import { spawn, type ChildProcess } from "child_process";
import fs from "fs";
import path from "path";
import { framePageHeight, writePhoneFrame } from "./phoneFrame";
import { getStartPageHtml, startPageHasSecrets, type StartPageContext } from "./startPage";
import { profilesRoot } from "./appSettings";
import { CdpPipe } from "./cdpPipe";
import { applyCookies, COOKIE_WAIT_MS, cookiesPending, readCookies, setCookiesRetrying, toCdp } from "./cookies";
import { takePendingCookies } from "./syncState";
import { launchFirefox, stopFirefox, type FxProxy } from "./firefox";
import { FIREFOX_CONTROL_PREF, FIREFOX_PHONE_PREF, hasFirefoxScript } from "./firefoxDock";
import { FirefoxControl, newControlSecret } from "./firefoxControl";
import { isStealthExe, stealthConfig, stealthEnv, stealthIdentity, stealthOsOf, type StealthIdentity } from "./stealthFox";
import { ChromeWindow, FirefoxWindow, type ToolWindow } from "./windowSync";
import { dockTileImage, dockTileResults, FIREFOX_BADGE_PREF, hideProfileIcon, iconArgs, planProfileIcon, showProfileIcon } from "./profileIcon";
import { inspectExtension, prepareExtensions, syncFirefoxExtensions, type ExtEngine } from "./extensions";
import { acceptLanguages, applyEnvironmentToChrome, firefoxEnvironmentPrefs, isPhoneFrame, openTab, resolveEnvironment } from "./geo";
import { clearProfileData, isClearMode, markQuick, PAGE_CACHE_LIMIT_MB, trimProfile } from "./profileClean";
import { pickBrowser } from "./browsers";
import { chooseUpstream, startProfileProxy, type ProfileProxy } from "./profileProxy";
import {
  alignChromeUa,
  alignFirefoxUa,
  firefoxIdentityPrefs,
  firefoxVersionOf,
  platformFor,
  resolveHardware,
  userAgentMetadata,
  writeChromeDnt,
  type Brand,
  type HardwareSettings,
} from "./fingerprint";

type LaunchProfile = {
  id: string;
  /** #N — shown on the browser's taskbar / Dock icon */
  number?: number;
  name: string;
  remark: string;
  browserType: string;
  browserVersion: number;
  /** "manual" = exactly browserVersion (a downloaded DiceCore engine); "auto" = this computer’s Chrome */
  versionMode?: string;
  os: string;
  osVersion: string;
  userAgent: string;
  proxy: { type: string; host: string; port: number; username: string | null; password: string | null } | null;
  /** saved proxies tried in order if the main one doesn’t answer */
  backupProxies?: { name?: string; type: string; host: string; port: number; username: string | null; password: string | null }[];
  /** accounts: the start page shows the username and a live 2FA code */
  platforms: { platformKey: string; username?: string | null; twoFAKey?: string | null }[];
  group?: { name: string } | null;
  tags?: string[];
  tabs: { url: string; order: number }[];
  fingerprint: {
    webrtc?: string;
    language?: string;
    customLanguage?: string;
    timezone?: string;
    timezoneCustom?: string | null;
    location?: string;
  } & HardwareSettings | null;
  /** Imported cookie (normalize করা JSON) */
  cookie?: string | null;
  /** a temporary profile: its folder is deleted when the browser closes */
  quick?: boolean;
  /** none | cookies | cache | all — cleared after the browser closes */
  clearOnClose?: string;
  /** bookmarks, startup, home page, colour, downloads, privacy toggles (browserPrefs.ts) */
  browserPrefs?: unknown;
  /** extra protection, experimental (protection.ts) */
  protection?: unknown;
  /** Extension center — এই profile-এ যা বসবে (backend ঠিক করে দেয়) */
  extensions?: { storeId: string; name?: string }[];
};

export type LaunchResult = { automation: Automation | null; warnings: string[]; headless?: boolean };

/** cdp: DiceCore (Chrome DevTools Protocol); webDriverBiDi: DiceFox (Firefox) */
export type Automation = { wsEndpoint: string; debugPort: number; protocol: "cdp" | "webDriverBiDi" };

export type LaunchOptions = { automation?: boolean; headless?: boolean };

const readOptions = (raw: unknown): LaunchOptions => {
  const o = (raw ?? {}) as Record<string, unknown>;
  return { automation: o.automation === true, headless: o.headless === true };
};

/** A free port on 127.0.0.1 (for Firefox's WebDriver BiDi server) */
const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address() as net.AddressInfo;
      srv.close(() => resolve(port));
    });
  });

/** Wait until Firefox's WebDriver BiDi server takes connections */
const waitForPort = async (port: number, proc: ChildProcess, ms = 30000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (proc.exitCode !== null) throw new Error("Firefox closed before it was ready.");
    const ok = await new Promise<boolean>((resolve) => {
      const s = net.connect({ host: "127.0.0.1", port }, () => {
        s.destroy();
        resolve(true);
      });
      s.once("error", () => resolve(false));
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Firefox did not open its automation port.");
};

type Running = {
  proc: ChildProcess;
  proxy?: ProfileProxy;
  cdp?: CdpPipe;
  engine: "chromium" | "firefox";
  /** Local API দিয়ে খোলা — Puppeteer / Playwright-এর DevTools ঠিকানা */
  automation?: Automation;
  /** no window (automation only) */
  headless?: boolean;
  /** DiceFox: the window tools' connection (arrange, synchronizer) */
  control?: FirefoxControl;
};
const running = new Map<string, Running>();

/** অন্য module (যেমন data import) চালু profile জানতে */
export const isProfileRunning = (id: string) => running.has(id);

/** Being opened (its engine may still be downloading): not in `running` yet */
const opening = new Set<string>();
export const isProfileOpening = (id: string) => opening.has(id);

/** The browser program of each open profile */
export const runningPrograms = () => [...running.values()].map((e) => e.proc.spawnfile);

/** Main browser process of each open profile (CPU / memory) */
export const runningPids = () => [...running.entries()].flatMap(([id, e]) => (e.proc.pid ? [{ id, pid: e.proc.pid }] : []));

/** The proxy an open profile goes through (for traffic and exit-IP checks) */
export const runningProxies = () => [...running.entries()].filter(([, e]) => !!e.proxy).map(([id, e]) => ({ id, proxy: e.proxy! }));

/**
 * Open profiles with a window that can be arranged and synchronized: DiceCore, and DiceFox on an engine with
 * dicelogin.cfg. Headless ones aren't included.
 */
export const runningWindows = (): ToolWindow[] =>
  [...running.entries()].flatMap(([id, e]): ToolWindow[] => {
    if (e.headless) return [];
    if (e.engine === "chromium") return e.cdp && !e.cdp.isClosed ? [new ChromeWindow(id, e.cdp)] : [];
    const proc = e.proc;
    return e.control && !e.control.closed ? [new FirefoxWindow(id, e.control, () => running.get(id)?.proc === proc)] : [];
  });

/** Open DiceFox profiles that can't use the window tools (a Firefox without DiceLogin's script) */
export const runningWithoutWindowTools = () =>
  [...running.entries()].filter(([, e]) => !e.headless && e.engine === "firefox" && !e.control).map(([id]) => id);

/** Cookie export / editor: the open profile's DevTools pipe (Chrome) or its engine */
export const runningInfo = (id: string) => {
  const e = running.get(id);
  return e ? { engine: e.engine, cdp: e.cdp } : null;
};

/** Profiles DiceLogin is reading or writing while they are closed — can't be opened meanwhile */
const busy = new Set<string>();
/** Leftovers of a closed profile being deleted: opening it waits these moments */
const trimming = new Map<string, Promise<void>>();
export const withProfileBusy = async <T>(id: string, fn: () => Promise<T>): Promise<T> => {
  if (busy.has(id) || running.has(id)) throw new Error("This profile is busy. Try again in a moment.");
  busy.add(id);
  try {
    await trimming.get(id);
    return await fn();
  } finally {
    busy.delete(id);
  }
};

/** The program for this profile: DiceLogin's own engine of its version (downloaded first if needed) */
const pickProgram = (profile: LaunchProfile) =>
  pickBrowser(
    profile.browserType === "firefox" ? "firefox" : "chromium",
    profile.versionMode === "manual" ? "manual" : "auto",
    profile.browserVersion || null,
    // on a computer it may open in the stealth engine (phones keep the standard ones)
    !!stealthOsOf(profile.os),
    profile.browserType === "firefox" ? null : lastChromeMajor(path.join(profilesRoot(), profile.id)),
  );

/** "Chrome/146.0.7680.153" from the running browser */
const chromeFullVersion = async (cdp: CdpPipe) => {
  try {
    const v = await cdp.send<{ product: string }>("Browser.getVersion", {}, 5000);
    return /\/([\d.]+)/.exec(v.product)?.[1] ?? null;
  } catch {
    return null;
  }
};

/** The browser's own Client Hint brands (Chrome adds a "GREASE" brand that changes by version) */
const realHints = async (cdp: CdpPipe): Promise<{ brands?: Brand[]; fullVersionList?: Brand[] } | undefined> => {
  try {
    const { targetInfos } = await cdp.send<{ targetInfos: { targetId: string; type: string; url: string }[] }>("Target.getTargets", {}, 5000);
    const page = targetInfos.find((t) => t.type === "page" && !isPhoneFrame(t.url));
    if (!page) return undefined;
    const { sessionId } = await cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId: page.targetId, flatten: true }, 5000);
    try {
      const r = await cdp.send<{ result?: { value?: string } }>(
        "Runtime.evaluate",
        {
          expression:
            "navigator.userAgentData ? navigator.userAgentData.getHighEntropyValues(['fullVersionList']).then((v) => JSON.stringify({ brands: navigator.userAgentData.brands, fullVersionList: v.fullVersionList })) : ''",
          awaitPromise: true,
          returnByValue: true,
        },
        5000,
        sessionId,
      );
      return r.result?.value ? (JSON.parse(r.result.value) as { brands: Brand[]; fullVersionList: Brand[] }) : undefined;
    } finally {
      await cdp.send("Target.detachFromTarget", { sessionId }, 5000).catch(() => undefined);
    }
  } catch {
    return undefined;
  }
};

/**
 * A quick profile's folder goes for good. On a busy computer Windows can hold its files for a while, so it's
 * tried again; what still can't be deleted keeps its mark and goes the next time DiceLogin starts.
 */
const deleteQuickFolder = async (dir: string) => {
  for (const ms of [1500, 5000, 20_000, 60_000]) {
    await new Promise((res) => setTimeout(res, ms));
    try {
      return clearProfileData(dir, "chromium", "all");
    } catch (err) {
      if (fs.existsSync(dir)) markQuick(dir);
      console.error("Deleting a quick profile's data failed:", (err as Error).message);
    }
  }
};

/** "When closed, clear …" (profile setting) — after the browser has exited */
const afterClose = (id: string, dir: string, engine: "chromium" | "firefox", mode: unknown, quick = false) => {
  if (quick) return void deleteQuickFolder(dir);
  if (mode !== "all") {
    setTimeout(() => {
      // opened again already, or being backed up: after the next close
      if (opening.has(id) || running.has(id) || busy.has(id) || trimming.has(id)) return;
      const job = trimProfile(dir, engine)
        .catch((err: Error) => console.error("Deleting a profile's leftovers failed:", err.message))
        .finally(() => trimming.delete(id));
      trimming.set(id, job);
    }, 10_000).unref();
  }
  if (!isClearMode(mode) || mode === "none") return;
  // give the browser a moment to release its files
  setTimeout(() => {
    try {
      clearProfileData(dir, engine, mode);
    } catch (err) {
      console.error("Clearing profile data failed:", (err as Error).message);
    }
  }, 1500);
};

/** Local API: চালু profile-এর automation ঠিকানা (না থাকলে null) */
export const automationOf = (id: string) => running.get(id)?.automation ?? null;
export const runningIds = () => [...running.keys()];
/** open profiles without a window */
export const headlessIds = () => [...running.entries()].filter(([, e]) => e.headless).map(([id]) => id);

/**
 * Chrome "--remote-debugging-port=0" দিলে নিজে একটা খালি port নেয় ও user-data-dir-এ
 * DevToolsActivePort লেখে (১ম লাইন port, ২য় লাইন browser-এর ws path)।
 */
const readDevToolsPort = async (profileDir: string, proc: ChildProcess): Promise<Automation> => {
  const file = path.join(profileDir, "DevToolsActivePort");
  for (let i = 0; i < 100; i++) {
    if (proc.exitCode !== null) throw new Error("Chrome closed before it was ready.");
    try {
      const [port, wsPath] = fs.readFileSync(file, "utf8").split(/\r?\n/);
      if (/^\d+$/.test(port) && wsPath?.startsWith("/devtools/browser/")) {
        return { debugPort: Number(port), wsEndpoint: `ws://127.0.0.1:${port}${wsPath}`, protocol: "cdp" };
      }
    } catch {
      /* এখনো লেখা হয়নি */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("Chrome did not open its automation port.");
};


// ─── helpers ─────────────────────────────────────────────────

const isWebUrl = (u: string) => {
  try {
    const { protocol } = new URL(u);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
};


const broadcast = (id: string, state: "running" | "stopped") => {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send("browser:status", { id, state });
};

const closeProxy = async (p?: ProfileProxy) => {
  await p?.close();
};

/** Renderer থেকে আসা data যাচাই — ভুল হলে Error */
const validate = (raw: unknown): LaunchProfile => {
  const p = raw as Partial<LaunchProfile> | null;
  if (!p || typeof p.id !== "string" || !/^[a-z0-9]{10,40}$/i.test(p.id)) throw new Error("Invalid profile.");
  if (typeof p.userAgent !== "string" || p.userAgent.length > 1000 || /[\r\n]/.test(p.userAgent)) {
    throw new Error("Invalid user-agent.");
  }
  if (p.proxy) {
    const { type, host, port } = p.proxy;
    if (!["http", "https", "socks5", "socks4", "ssh"].includes(type) || typeof host !== "string" || !/^[\w.-]{1,253}$/.test(host)) {
      throw new Error("Invalid proxy.");
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid proxy port.");
  }
  return p as LaunchProfile;
};

/** a page with 2FA keys stays on disk only until the browser has read it */
const START_PAGE_SECRET_MS = 30_000;

const writeStartPage = (file: string, profile: LaunchProfile, ctx: StartPageContext) => {
  fs.writeFileSync(file, getStartPageHtml(profile, ctx), "utf-8");
  if (startPageHasSecrets(profile)) setTimeout(() => fs.rm(file, { force: true }, () => undefined), START_PAGE_SECRET_MS).unref();
};

const OS_NAME: Record<string, string> = { windows: "Windows", mac: "macOS", linux: "Linux" };

/** A desktop profile set up as another system than this computer's — sites can notice (fonts, graphics, keyboard) */
/** Port-scan protection: a website asking for localhost or the local network is refused at once, with no prompt */
const LOCAL_NETWORK = ["local-network-access", "local-network", "loopback-network"];

/** chrome: DiceCore, which can't give another system's fonts and graphics; DiceFox's stealth engine can */
export const osMismatchWarning = (profileOs: string, host = hostOs(), chrome = false) =>
  OS_NAME[profileOs] && profileOs !== host
    ? `This profile is set up as ${OS_NAME[profileOs]} but runs on ${OS_NAME[host]}. Careful sites can notice the difference (fonts, graphics).` +
      (chrome ? ` A DiceFox profile hides it better.` : "")
    : null;

/** The profile's local proxy (with failover to backup proxies); fail-closed — no proxy, no browser */
const openProfileProxy = async (profile: LaunchProfile) => {
  if (!profile.proxy) return { proxy: undefined, warning: null as string | null };
  const backups = (profile.backupProxies ?? []).filter((b) => b && ["http", "https", "socks5", "socks4", "ssh"].includes(b.type) && b.host && b.port);
  const { upstream, close, warning } = await chooseUpstream(profile.proxy, backups);
  return { proxy: await startProfileProxy(upstream, close), warning };
};

const tabsOf = (profile: LaunchProfile) =>
  [
    ...(profile.platforms ?? []).map((p) => `https://${p.platformKey}`),
    ...[...(profile.tabs ?? [])].sort((a, b) => a.order - b.order).map((t) => t.url),
  ].filter(isWebUrl);

/** DiceFox — Firefox; Chrome-এর data-র সাথে না মেশাতে আলাদা folder */
const launchDiceFox = async (profile: LaunchProfile, opts: LaunchOptions) => {
  const picked = await pickProgram(profile);
  const firefox = picked.exe;

  const dir = path.join(profilesRoot(), `${profile.id}-firefox`);
  fs.mkdirSync(dir, { recursive: true });
  if (profile.quick === true) markQuick(dir);

  // Proxy — fail-closed: tunnel না হলে browser খোলে না
  const { proxy: localProxy, warning: proxyWarning } = await openProfileProxy(profile);
  const fxProxy: FxProxy = localProxy ? { scheme: "http", host: "127.0.0.1", port: Number(new URL(localProxy.url).port) } : null;

  const startPage = path.join(dir, "start_page.html");
  const userPrefs = readPrefs(profile.browserPrefs);
  // "Continue where I left off": Firefox reopens the last tabs by itself
  const urls = userPrefs?.startup === "continue" ? [] : [`file:///${startPage.replace(/\\/g, "/")}`, ...tabsOf(profile)];
  // bookmarks and settings (Firefox is closed now, so its database can be written)
  const prefWarnings: string[] = [];
  let customPrefs: [string, string | number | boolean][] = [];
  try {
    customPrefs = applyFirefoxPrefs(dir, profile.browserPrefs);
  } catch (err) {
    prefWarnings.push(`Bookmarks weren't updated: ${(err as Error).message}`);
  }

  // Extension center — signed .xpi profile-এর extensions/ folder-এ; বাদ গেলে মুছে
  const ext = await prepareExtensions("firefox", profile.extensions ?? []);
  syncFirefoxExtensions(dir, ext.ready);

  // Location and language matched to the proxy (stock Firefox can't change its time zone; the stealth engine can)
  const stealth = isStealthExe(firefox) ? stealthOsOf(profile.os) : undefined;
  const env = await resolveEnvironment(profile.fingerprint, localProxy?.upstream ?? profile.proxy);
  if (!stealth) env.timezone = undefined;
  // written now that the proxy's place is known (the page shows it)
  writeStartPage(startPage, { ...profile, userAgent: alignFirefoxUa(profile.userAgent, picked.version ?? firefoxVersionOf(firefox)) }, {
    engineVersion: picked.version ?? firefoxVersionOf(firefox),
    place: env.place,
    language: env.language,
  });

  // automation: WebDriver BiDi on a port of 127.0.0.1 (Puppeteer, Selenium 4)
  const bidiPort = opts.automation ? await freePort() : null;
  // the window tools (arrange, synchronizer): dicelogin.cfg listens on this port of 127.0.0.1 for DiceLogin only
  const control = !opts.headless && hasFirefoxScript(firefox) ? { port: await freePort(), secret: newControlSecret() } : null;
  // the profile's own taskbar / Dock icon (logo with its number)
  const icon = await planProfileIcon(profile, "firefox", !!opts.headless);
  const hw = resolveHardware(profile.fingerprint, profile.os);
  // Android / iOS opened by hand: every tab in Firefox's Responsive Design Mode (dicelogin.cfg in the engine), the
  // phone in the middle of a window tall enough for it. Automation, and a Firefox without the script, keep a narrow
  // window shaped like a phone.
  const phoneView = hw.phone && hw.screen && !bidiPort && !opts.headless && hasFirefoxScript(firefox) ? { width: hw.screen.width, height: framePageHeight(hw.screen.height), dpr: hw.screen.dpr } : null;
  const phoneWindow = phoneView
    ? ["-width", "900", "-height", String(Math.min(phoneView.height + 260, screen.getPrimaryDisplay().workArea.height))]
    : hw.phone
      ? ["-width", "450", "-height", "900"]
      : [];
  const extraArgs = [...(bidiPort ? [`--remote-debugging-port=${bidiPort}`] : []), ...(opts.headless ? ["-headless"] : []), ...phoneWindow, ...iconArgs(icon)];
  const phonePrefs: [string, string | number | boolean][] = [
    [FIREFOX_PHONE_PREF, !!phoneView],
    ...(phoneView
      ? ([
          ["devtools.responsive.viewport.width", phoneView.width],
          ["devtools.responsive.viewport.height", phoneView.height],
          // (whole numbers only)
          ["devtools.responsive.viewport.pixelRatio", Math.round(phoneView.dpr)],
          ["devtools.responsive.touchSimulation.enabled", true],
          ["devtools.responsive.showUserAgentInput", false],
          ["devtools.responsive.reloadNotification.enabled", false],
          // in Responsive Design Mode Firefox itself follows the pages' <meta name="viewport"> (touch is on); the pref
          // would also lay out pages without one wider than the phone (an earlier launch may have saved it on)
          ["dom.meta-viewport.enabled", false],
        ] as [string, string | number | boolean][])
      : []),
    // Firefox's New Tab and Home pages are made for a computer and would be cut off at the side: new tabs open blank,
    // and so does Home unless a home page is chosen (written either way: Firefox keeps what an earlier launch set)
    ["browser.newtabpage.enabled", !phoneView],
    ...(customPrefs.some(([k]) => k === "browser.startup.homepage") ? [] : ([["browser.startup.homepage", phoneView ? "about:blank" : "about:home"]] as [string, string][])),
  ];
  const bidiPrefs: [string, string | number | boolean][] = bidiPort
    ? [
        ["remote.active-protocols", 1],
        ["remote.allowed-origins", ""],
        ["remote.allowed-hosts", "127.0.0.1,localhost"],
      ]
    : [];

  let proc: ChildProcess;
  try {
    // the user-agent follows the installed Firefox version, so it never claims another one
    const fxProfile = { ...profile, userAgent: alignFirefoxUa(profile.userAgent, picked.version ?? firefoxVersionOf(firefox)) };
    // the stealth engine: the profile's device (kept in its folder), with this start's place and language
    let stealthPrefs: [string, string | number | boolean][] = [];
    let stealthVars: Record<string, string> | undefined;
    if (stealth) {
      const identity = await stealthIdentity(dir, firefox, {
        os: stealth,
        major: Number((picked.version ?? "0").split(".")[0]),
        cores: hw.cores,
        screen: hw.screen ? { width: hw.screen.width, height: hw.screen.height } : undefined,
        display: screen.getPrimaryDisplay().workAreaSize,
      }).catch((err: Error) => {
        // still the stealth engine (time zone, place, language), with this computer's own device
        prefWarnings.push(`The profile's device couldn't be made (${err.message}), so it shows this computer's.`);
        return { v: 1, key: "", config: {}, prefs: {} } as StealthIdentity;
      });
      const config = stealthConfig(identity, {
        timezone: env.timezone,
        geolocation: env.blockLocation ? undefined : env.geolocation,
        language: env.language,
        publicIp: env.place?.ip,
        dpr: screen.getPrimaryDisplay().scaleFactor,
      });
      // what pages read and what the server is sent say the same
      if (fxProfile.userAgent) Object.assign(config, { "navigator.userAgent": fxProfile.userAgent, "headers.User-Agent": fxProfile.userAgent });
      stealthVars = { ...identity.env, ...stealthEnv(config) };
      stealthPrefs = Object.entries(identity.prefs);
    }
    proc = await launchFirefox(firefox, dir, fxProfile, fxProxy, urls, [
      // (the identity's own first: DiceLogin's settings below win)
      ...stealthPrefs,
      ...firefoxIdentityPrefs(profile.os, profile.osVersion, hw).filter(([k]) => !(phoneView && k === "dom.meta-viewport.enabled")),
      ...firefoxEnvironmentPrefs(env),
      ...customPrefs,
      ...firefoxProtectionPrefs(readProtection(profile.protection)),
      ...bidiPrefs,
      ...phonePrefs,
      // (empty clears what an earlier launch saved)
      [FIREFOX_CONTROL_PREF, control ? `${control.port}:${control.secret}` : ""] as [string, string],
      // macOS: the number on the Dock icon (dicelogin.cfg in the engine reads it)
      ...(icon?.label && process.platform === "darwin" ? [[FIREFOX_BADGE_PREF, icon.label] as [string, string]] : []),
    ], extraArgs, stealthVars);
  } catch (err) {
    hideProfileIcon(icon, undefined);
    await closeProxy(localProxy);
    throw err;
  }
  running.set(profile.id, {
    proc,
    proxy: localProxy,
    engine: "firefox",
    headless: !!opts.headless,
    control: control ? new FirefoxControl(control.port, control.secret) : undefined,
  });
  broadcast(profile.id, "running");
  showProfileIcon(icon, proc.pid);
  proc.once("exit", () => {
    hideProfileIcon(icon, proc.pid);
    const entry = running.get(profile.id);
    if (entry?.proc === proc) {
      running.delete(profile.id);
      entry.control?.close();
      void closeProxy(entry.proxy);
      afterClose(profile.id, dir, "firefox", profile.clearOnClose, profile.quick === true);
      broadcast(profile.id, "stopped");
    }
  });
  let automation: Automation | null = null;
  if (bidiPort) {
    try {
      await waitForPort(bidiPort, proc);
      automation = { wsEndpoint: `ws://127.0.0.1:${bidiPort}/session`, debugPort: bidiPort, protocol: "webDriverBiDi" };
      const entry = running.get(profile.id);
      if (entry?.proc === proc) entry.automation = automation;
    } catch (err) {
      proc.kill();
      throw err;
    }
  }
  return {
    automation,
    headless: !!opts.headless,
    warnings: [...(picked.warning ? [picked.warning] : []), ...(proxyWarning ? [proxyWarning] : []), ...ext.warnings, ...env.warnings, ...prefWarnings, ...[osMismatchWarning(profile.os)].filter((w): w is string => !!w)],
  } satisfies LaunchResult;
};

// ─── launch / stop ───────────────────────────────────────────

const launch = async (raw: unknown, rawOpts?: unknown): Promise<LaunchResult> => {
  const profile = validate(raw);
  if (opening.has(profile.id)) throw new Error("This profile is already opening.");
  opening.add(profile.id);
  try {
    return await openProfile(profile, rawOpts);
  } finally {
    opening.delete(profile.id);
  }
};

const openProfile = async (profile: LaunchProfile, rawOpts?: unknown): Promise<LaunchResult> => {
  const opts = readOptions(rawOpts);
  const automate = !!opts.automation;
  // a browser without a window is only useful to scripts
  if (opts.headless && !automate) throw new Error("Headless profiles are for automation (Local API or cloud API).");
  if (running.has(profile.id)) throw new Error("This profile is already open.");
  if (busy.has(profile.id)) throw new Error("DiceLogin is working on this profile's cookies. Try again in a moment.");
  await trimming.get(profile.id);
  if (profile.browserType === "firefox") {
    return launchDiceFox(profile, opts);
  }

  const picked = await pickProgram(profile);
  const { exe: chrome, version: engineVersion } = picked;

  const profileDir = path.join(profilesRoot(), profile.id);
  // the user-agent follows the installed Chrome version, so it never claims another one
  const userAgent = alignChromeUa(profile.userAgent, engineVersion);
  const hw = resolveHardware(profile.fingerprint, profile.os);
  fs.mkdirSync(profileDir, { recursive: true });
  if (profile.quick === true) markQuick(profileDir);

  // Android / iOS: the page as a phone in the middle of the window (phoneFrame.ts). Automation keeps a narrow
  // window shaped like a phone: its scripts expect only the pages' own tabs.
  const phoneFrame =
    hw.phone && hw.screen && !automate
      ? writePhoneFrame(profileDir, { label: profile.os === "ios" ? "iPhone" : "Android", width: hw.screen.width, height: framePageHeight(hw.screen.height) })
      : undefined;
  if (!phoneFrame) fs.rmSync(path.join(profileDir, "phone_frame"), { recursive: true, force: true });

  const args = [
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    `--disk-cache-size=${PAGE_CACHE_LIMIT_MB * 1024 * 1024}`,
    // DevTools pipe — cookie বসানো ও ঠিকমতো বন্ধ করার জন্য; network port খোলে না
    "--remote-debugging-pipe",
    // DevTools control makes Chrome report navigator.webdriver = true, which sites read as "automated
    // browser" — a profile opened from DiceLogin must look like a normal Chrome
    "--disable-blink-features=AutomationControlled",
    // …without the yellow "unsupported command-line flag" bar Chrome would show for the line above
    "--test-type",
    // no "Chrome for Testing is only for automated testing" bar (DiceCore is a Chrome for Testing build)
    // and no "Sign in to Chromium?" button next to the address bar
    "--disable-infobars",
    "--disable-signin-promo-on-avatar-pill-for-testing",
    `--user-agent=${userAgent}`,
    // Android / iOS: every page has touch events from its first moment (DevTools' touch setting can come too late)
    ...(hw.phone ? ["--touch-events=enabled"] : []),
    ...(phoneFrame ? ["--auto-open-devtools-for-tabs", `--custom-devtools-frontend=${phoneFrame}`] : []),
    ...(opts.headless ? ["--headless=new"] : []),
    // tests only: Chrome's own log, to see why it stopped answering (chrome-stderr.log in the profile folder)
    ...(process.env.DICELOGIN_CHROME_LOG ? ["--enable-logging=stderr"] : []),
  ];
  // what DiceLogin's own engine does itself; the page script does the rest
  const can = engineSwitches(chrome);
  const plan = planEngine(can, readProtection(profile.protection), hw, profile.os, hostOs());
  args.push(...plan.args);
  // Extension center — store থেকে (cache) তৈরি; বসানো হয় pipe দিয়ে (Chrome 137+ --load-extension মানে না)
  const ext = await prepareExtensions("chromium", profile.extensions ?? []);
  if (ext.ready.length) args.push("--enable-unsafe-extension-debugging");

  // Local API: Puppeteer / Playwright-এর জন্য DevTools port (শুধু 127.0.0.1-এ; Chrome নিজে খালি port নেয়)
  if (automate) {
    args.push("--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1");
    fs.rmSync(path.join(profileDir, "DevToolsActivePort"), { force: true }); // আগের run-এর পুরনো file
  }

  // Proxy — fail-closed: tunnel না হলে browser খোলে না
  const { proxy: localProxy, warning: proxyWarning } = await openProfileProxy(profile);
  if (localProxy) {
    args.push(`--proxy-server=${localProxy.url}`);
    // nothing is looked up on this computer’s DNS — only the local proxy is reachable by address
    args.push("--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1");
  }

  // Privacy (New profile → Privacy)
  const fp = profile.fingerprint;
  args.push(...webrtcArgs(fp?.webrtc));
  // Time zone, location and language — chosen, or matched to the proxy (looked up through it)
  const env = await resolveEnvironment(fp, localProxy?.upstream ?? profile.proxy);
  if (env.language) args.push(`--lang=${env.language}`, `--accept-lang=${acceptLanguages(env.language).join(",")}`);

  // Start page দিয়ে খোলে; account site ও start pages (শুধু http/https) cookie বসানোর পরে
  writeChromeDnt(profileDir, hw.dnt);
  writeChromeFixedFont(profileDir, plan.fontsOs);
  // bookmarks, downloads, colour and privacy settings — into Chrome's own files while it's closed
  const prefWarnings: string[] = [];
  try {
    args.push(...applyChromePrefs(profileDir, profile.browserPrefs));
  } catch (err) {
    prefWarnings.push(`Browser settings weren't applied: ${(err as Error).message}`);
  }
  const userPrefs = readPrefs(profile.browserPrefs);
  const continueSession = userPrefs?.startup === "continue";
  const startPage = path.join(profileDir, "start_page.html");
  // the page shows the user-agent the browser really sends (matched to the engine's version)
  writeStartPage(startPage, { ...profile, userAgent }, { engineVersion, place: env.place, timezone: env.timezone, language: env.language });
  // "Continue where I left off": Chrome restores the last tabs (--restore-last-session) and nothing else opens
  // the profile's own taskbar / Dock icon (logo with its number)
  const icon = await planProfileIcon(profile, "chromium", !!opts.headless);
  args.push(...iconArgs(icon));
  if (!continueSession) args.push(`file:///${startPage.replace(/\\/g, "/")}`);
  // Chrome keeps the home page setting protected — it opens as the first start page instead
  const tabs = continueSession ? [] : [...(userPrefs?.homepage ? [userPrefs.homepage] : []), ...tabsOf(profile)];

  const proc = await new Promise<ChildProcess>((resolve, reject) => {
    // fd 3/4 = DevTools pipe
    const log = process.env.DICELOGIN_CHROME_LOG ? fs.openSync(path.join(profileDir, "chrome-stderr.log"), "a") : "ignore";
    const proc = spawn(chrome, args, { stdio: ["ignore", "ignore", log, "pipe", "pipe"] });
    if (typeof log === "number") fs.closeSync(log); // the child has its own copy
    proc.once("error", async (err) => {
      hideProfileIcon(icon, undefined);
      await closeProxy(localProxy);
      reject(new Error(`Chrome could not start: ${err.message}`));
    });
    proc.once("spawn", () => {
      running.set(profile.id, { proc, proxy: localProxy, engine: "chromium", headless: !!opts.headless });
      broadcast(profile.id, "running");
      showProfileIcon(icon, proc.pid);
      resolve(proc);
    });
    // User নিজে Chrome বন্ধ করলেও UI ও proxy পরিষ্কার হয়
    proc.once("exit", () => {
      hideProfileIcon(icon, proc.pid);
      const entry = running.get(profile.id);
      if (entry?.proc === proc) {
        running.delete(profile.id);
        void closeProxy(entry.proxy);
        afterClose(profile.id, profileDir, "chromium", profile.clearOnClose, profile.quick === true);
        broadcast(profile.id, "stopped");
      }
    });
  });

  if (automate) {
    try {
      const automation = await readDevToolsPort(profileDir, proc);
      const entry = running.get(profile.id);
      if (entry?.proc === proc) entry.automation = automation;
    } catch (err) {
      proc.kill();
      throw err;
    }
  }

  let cdp: CdpPipe | undefined;
  try {
    cdp = new CdpPipe(proc);
    const entry = running.get(profile.id);
    if (entry?.proc === proc) entry.cdp = cdp;
  } catch {
    cdp = undefined; // pipe না পেলে cookie ছাড়া সাধারণভাবে চলবে
  }

  const warnings = [...(picked.warning ? [picked.warning] : []), ...(proxyWarning ? [proxyWarning] : []), ...ext.warnings, ...env.warnings, ...prefWarnings, ...[osMismatchWarning(profile.os, undefined, !can.has("os-fonts"))].filter((w): w is string => !!w)];

  // Time zone / location / language in every tab — before any site opens
  const shield = protectionScript(plan.protection, profile.os);
  const workerShield = protectionScript(plan.protection, profile.os, plan.workerCores, plan.workerPlatform);
  try {
    if (!cdp) throw new Error("DevTools pipe unavailable.");
    const denied = [...(hw.blockMedia ? ["videoCapture", "audioCapture"] : []), ...(hw.blockLocalNetwork ? LOCAL_NETWORK : [])];
    for (const name of denied) {
      await cdp.send("Browser.setPermission", { permission: { name }, setting: "denied" }).catch(() => undefined);
    }
    const fullVersion = engineVersion ?? (await chromeFullVersion(cdp));
    await applyEnvironmentToChrome(cdp, env, {
      userAgent,
      platform: platformFor(profile.os, profile.osVersion).nav,
      acceptLanguage: env.language ? acceptLanguages(env.language).join(",") : undefined,
      // iOS Chrome is WebKit and has no Client Hints
      metadata:
        profile.os === "ios" || !fullVersion
          ? undefined
          : userAgentMetadata(profile.os, profile.osVersion, fullVersion, await realHints(cdp)),
      screen: hw.screen,
      cores: hw.cores,
      touch: hw.touch,
      phone: hw.phone
        ? {
            headless: !!opts.headless,
            mouseAsTouch: !automate,
            frame: !!phoneFrame,
            workArea: (w) => {
              const a = screen.getDisplayMatching({ x: w.left, y: w.top, width: w.width, height: w.height }).workArea;
              return { left: a.x, top: a.y, width: a.width, height: a.height };
            },
          }
        : undefined,
      protectionScript: shield,
      workerScript: workerShield,
      onProtectionFailed: (type, error) =>
        recordAppError(`Extra protection could not be added to a ${type}; it was closed instead`, { engine: "chromium", type, error }),
    });
  } catch (err) {
    if (env.timezone || env.geolocation || shield) {
      // fail closed: a profile with a proxy must not show the real time zone, nor one with extra protection
      // the real canvas and graphics card
      proc.kill();
      const what = env.timezone || env.geolocation ? "time zone and location" : "extra protection";
      throw new Error(`The profile's ${what} could not be set: ${(err as Error).message}`);
    }
  }

  // macOS: this browser's Dock icon becomes the profile's (after the set-up, which must go first)
  const tile = dockTileImage(icon);
  if (tile && cdp) {
    await cdp.send("Browser.setDockTile", { image: tile }, 5000).then(
      () => dockTileResults.set(profile.id, "ok"),
      (err: Error) => dockTileResults.set(profile.id, err.message),
    );
  }

  // Extension — site খোলার আগে (প্রতিবার; restart-এ নিজে থাকে না, তাই বাদ দিলে আপনিই চলে যায়)
  for (const e of ext.ready) {
    try {
      if (!cdp) throw new Error("DevTools pipe unavailable.");
      await cdp.send("Extensions.loadUnpacked", { path: e.path }, 30000);
    } catch (err) {
      warnings.push(`Extension ${e.name} wasn't added: ${(err as Error).message}`);
    }
  }

  // Cloud sync — cookies from the cloud copy replace this computer's (Chrome's cookie file can't travel)
  const syncedCookies = takePendingCookies(profile.id);
  if (syncedCookies) {
    try {
      if (!cdp) throw new Error("DevTools pipe unavailable.");
      const list = readCookies(syncedCookies);
      await cdp.send("Storage.clearCookies", {}, COOKIE_WAIT_MS);
      for (let i = 0; i < list.length; i += 500) {
        await setCookiesRetrying(cdp, list.slice(i, i + 500).map(toCdp));
      }
    } catch (err) {
      proc.kill();
      throw new Error(`The synced sign-ins could not be added: ${(err as Error).message}`);
    }
  }

  // Imported cookie — নতুন import হলে একবার, site খোলার আগে
  if (cookiesPending(profileDir, profile.cookie)) {
    try {
      if (!cdp) throw new Error("DevTools pipe unavailable.");
      await applyCookies(cdp, profileDir, String(profile.cookie));
    } catch (err) {
      proc.kill();
      throw new Error(`The imported cookies could not be added: ${(err as Error).message}`);
    }
  }

  for (const url of tabs) {
    if (cdp) {
      try {
        await openTab(cdp, url);
        continue;
      } catch (err) {
        // (opened any other way, the site would see this computer's own values)
        if (!cdp.isClosed) {
          warnings.push(`${url} wasn't opened: ${(err as Error).message}`);
          continue;
        }
        /* pipe বন্ধ — নিচে আলাদা Chrome command */
      }
    }
    // একই user-data-dir-এ চালু Chrome-কে নতুন tab খুলতে বলা
    spawn(chrome, [`--user-data-dir=${profileDir}`, url], { stdio: "ignore", detached: true }).unref();
  }
  return { automation: automationOf(profile.id), warnings, headless: !!opts.headless };
};

/** Local API থেকে — একই launch, error-এ throw */
export const launchProfile = launch;
export const stopProfile = (id: string) => stop(id);

const stop = async (id: unknown) => {
  if (typeof id !== "string") throw new Error("Invalid profile.");
  const entry = running.get(id);
  if (!entry) return;
  if (entry.engine === "firefox") {
    await stopFirefox(entry.proc);
    return;
  }
  // আগে ঠিকমতো বন্ধ (session/cookie disk-এ লেখা হয়), ৫ সেকেন্ডে না হলে kill
  const { proc } = entry;
  const force = setTimeout(() => proc.kill(), 5000);
  proc.once("exit", () => clearTimeout(force));
  if (!entry.cdp) {
    proc.kill();
    return;
  }
  try {
    await entry.cdp.send("Browser.close", {}, 3000);
  } catch {
    // Chrome often closes the pipe before it answers, while it's still writing cookies to disk —
    // killing it now would lose them. The timer above kills it if it really hangs.
  }
  // 'exit' handler map/proxy/broadcast সামলায়
};

// ─── IPC ─────────────────────────────────────────────────────

const guarded =
  <T>(fn: (...args: unknown[]) => Promise<T> | T) =>
  async (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    if (!isTrustedSender(event)) return { ok: false as const, error: "Not allowed." };
    try {
      return { ok: true as const, data: await fn(...args) };
    } catch (err) {
      return { ok: false as const, error: (err as Error).message };
    }
  };

export function registerLauncherIpc() {
  ipcMain.handle("browser:open", guarded((profile, opts) => launch(profile, opts)));
  ipcMain.handle("browser:close", guarded((id) => stop(id)));
  ipcMain.handle("browser:running", guarded(() => [...running.keys()]));
  // Extension center → "Add": store থেকে নামিয়ে নাম / version দেখা
  ipcMain.handle(
    "extensions:inspect",
    guarded((engine, storeId) => {
      if (engine !== "chromium" && engine !== "firefox") throw new Error("Unknown browser.");
      return inspectExtension(engine as ExtEngine, String(storeId));
    }),
  );

  // App বন্ধ হলে চালু browser-গুলোও বন্ধ — নইলে হিসাবের বাইরে চলতে থাকে
  app.on("before-quit", () => {
    for (const [, entry] of running) {
      if (entry.engine === "firefox" && entry.proc.pid) {
        // on Windows killing Firefox's launcher process leaves Firefox running — the whole tree
        killTree(entry.proc.pid);
      } else {
        entry.proc.kill();
      }
      void closeProxy(entry.proxy);
    }
  });
}
