// Time zone, location and language that match the profile's proxy.
// At launch we ask an IP-location service *through the proxy* where that exit IP is,
// then DiceCore (Chrome) gets the values over the DevTools pipe and DiceFox (Firefox) through user.js.
import { startPhoneView, type PhoneOptions, type PhoneView } from "./phoneView";
import crypto from "crypto";
import https from "https";
import tls from "tls";
import type { CdpPipe } from "./cdpPipe";
import { tunnelTo } from "./proxyTunnel";

export type Geo = {
  ip: string;
  countryCode: string;
  timezone: string;
  latitude: number;
  longitude: number;
  /** shown on the profile's start page ("" when the service doesn't say) */
  country?: string;
  region?: string;
  city?: string;
  postal?: string;
};

const text = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 80) : "");

export type GeoProxy = { type: string; host: string; port: number; username: string | null; password: string | null };

export type GeoSettings = {
  /** "proxy" (default; old profiles store "BasedOnIP") | "system" | "custom" */
  timezone?: string;
  timezoneCustom?: string | null;
  /** "proxy" | "block" | "system" */
  location?: string;
  /** "system" | "custom" | "proxy" */
  language?: string;
  customLanguage?: string;
};

/** What the browser should use; undefined = leave the computer's own value */
export type Environment = {
  timezone?: string;
  geolocation?: { latitude: number; longitude: number; accuracy: number };
  blockLocation: boolean;
  language?: string;
  /** where the proxy's exit IP is (only when it was looked up) — for the start page */
  place?: Geo;
  warnings: string[];
};

const LANG_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/;

export const isTimeZone = (tz: unknown): tz is string => {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** Old profiles store "BasedOnIP" — the same as "proxy" */
const mode = (v: string | undefined, fallback: string) => (!v || v === "BasedOnIP" ? fallback : v);

// Main language of a country (what most local visitors' browsers send)
const COUNTRY_LANG: Record<string, string> = {
  US: "en-US", GB: "en-GB", CA: "en-CA", AU: "en-AU", NZ: "en-NZ", IE: "en-IE", IN: "en-IN", SG: "en-SG", ZA: "en-ZA",
  NG: "en-NG", PH: "en-PH", PK: "en-PK", BD: "bn-BD", DE: "de-DE", AT: "de-AT", CH: "de-CH", FR: "fr-FR", BE: "fr-BE",
  LU: "fr-LU", ES: "es-ES", MX: "es-MX", AR: "es-AR", CO: "es-CO", CL: "es-CL", PE: "es-PE", VE: "es-VE", IT: "it-IT",
  PT: "pt-PT", BR: "pt-BR", NL: "nl-NL", PL: "pl-PL", CZ: "cs-CZ", SK: "sk-SK", HU: "hu-HU", RO: "ro-RO", BG: "bg-BG",
  GR: "el-GR", TR: "tr-TR", RU: "ru-RU", UA: "uk-UA", BY: "ru-RU", KZ: "ru-RU", SE: "sv-SE", NO: "nb-NO", DK: "da-DK",
  FI: "fi-FI", EE: "et-EE", LV: "lv-LV", LT: "lt-LT", HR: "hr-HR", RS: "sr-RS", SI: "sl-SI", IL: "he-IL", SA: "ar-SA",
  AE: "ar-AE", EG: "ar-EG", MA: "ar-MA", IR: "fa-IR", JP: "ja-JP", KR: "ko-KR", CN: "zh-CN", TW: "zh-TW", HK: "zh-HK",
  TH: "th-TH", VN: "vi-VN", ID: "id-ID", MY: "ms-MY",
};

export const languageForCountry = (countryCode: string) => COUNTRY_LANG[countryCode.toUpperCase()] ?? "en-US";

/** "de-DE" → "de-DE,de;q=0.9,en;q=0.8" style list for flags / prefs (without q values) */
export const acceptLanguages = (lang: string) => {
  const base = lang.split("-")[0];
  const list = [lang, base];
  if (base !== "en") list.push("en-US", "en");
  return [...new Set(list)];
};

// ─── Lookup through the proxy ────────────────────────────────

/** GET a JSON url through the proxy (TLS to the service, tunnelled through the proxy) */
const getJson = async (url: string, proxy: GeoProxy, timeoutMs: number) => {
  const u = new URL(url);
  const raw = await tunnelTo(proxy, u.hostname, 443, timeoutMs);
  const socket = tls.connect({ socket: raw, servername: u.hostname });
  // The request must go over this tunnel. (With `agent: false` Node ignores `createConnection` and
  // connects directly — the lookup then saw this computer's own IP, not the proxy's.)
  const agent = new https.Agent({ keepAlive: false });
  agent.createConnection = (() => socket) as typeof agent.createConnection;
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const req = https.request(
      {
        host: u.hostname,
        path: u.pathname + u.search,
        method: "GET",
        agent,
        timeout: timeoutMs,
        headers: { "User-Agent": "DiceLogin", Accept: "application/json", Connection: "close" },
      },
      (res) => {
        if ((res.statusCode ?? 0) >= 400) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (c: string) => {
          body += c;
          if (body.length > 100_000) req.destroy(new Error("Too large"));
        });
        res.on("end", () => {
          try {
            resolve(JSON.parse(body) as Record<string, unknown>);
          } catch {
            reject(new Error("Bad answer"));
          }
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("Timed out")));
    req.on("error", reject);
    req.end();
  }).finally(() => socket.destroy());
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v));

/** Two free services, tried in order. Each returns the same Geo shape or null. */
const PROVIDERS: { url: string; parse: (j: Record<string, unknown>) => Geo | null }[] = [
  {
    url: "https://ipwho.is/",
    parse: (j) => {
      const tz = (j.timezone as { id?: string } | undefined)?.id;
      if (j.success === false || !isTimeZone(tz)) return null;
      return {
        ip: String(j.ip ?? ""),
        countryCode: String(j.country_code ?? ""),
        timezone: tz,
        latitude: num(j.latitude),
        longitude: num(j.longitude),
        country: text(j.country),
        region: text(j.region),
        city: text(j.city),
        postal: text(j.postal),
      };
    },
  },
  {
    url: "https://ipapi.co/json/",
    parse: (j) => {
      if (j.error || !isTimeZone(j.timezone)) return null;
      return {
        ip: String(j.ip ?? ""),
        countryCode: String(j.country_code ?? ""),
        timezone: j.timezone,
        latitude: num(j.latitude),
        longitude: num(j.longitude),
        country: text(j.country_name),
        region: text(j.region),
        city: text(j.city),
        postal: text(j.postal),
      };
    },
  },
];

const cache = new Map<string, { geo: Geo; at: number }>();
const CACHE_MS = 10 * 60 * 1000;

export const parseGeo = (providerIndex: number, json: Record<string, unknown>) => {
  const g = PROVIDERS[providerIndex]?.parse(json) ?? null;
  return g && Number.isFinite(g.latitude) && Number.isFinite(g.longitude) && Math.abs(g.latitude) <= 90 && Math.abs(g.longitude) <= 180 ? g : null;
};

/** Where the proxy's exit IP is. Cached 10 minutes per proxy. Throws if no service answers. */
export const lookupGeo = async (proxy: GeoProxy, opts: { fresh?: boolean } = {}): Promise<Geo> => {
  // automated tests: fixed answer without the internet
  const fixed = process.env.DICELOGIN_TEST_GEO;
  if (fixed) return JSON.parse(fixed) as Geo;

  // the password is part of the key (hashed), so a changed password is checked again
  const key = crypto.createHash("sha256").update(JSON.stringify([proxy.type, proxy.host, proxy.port, proxy.username, proxy.password])).digest("hex");
  const hit = cache.get(key);
  if (hit && !opts.fresh && Date.now() - hit.at < CACHE_MS) return hit.geo;

  let lastError = "no answer";
  for (let i = 0; i < PROVIDERS.length; i++) {
    try {
      const geo = parseGeo(i, await getJson(PROVIDERS[i].url, proxy, 8000));
      if (geo) {
        cache.set(key, { geo, at: Date.now() });
        return geo;
      }
    } catch (err) {
      lastError = (err as Error).message;
    }
  }
  throw new Error(lastError);
};

/** Settings + proxy → what to apply. The location lookup only happens when something needs it. */
export const resolveEnvironment = async (fp: GeoSettings | null | undefined, proxy: GeoProxy | null): Promise<Environment> => {
  const tzMode = mode(fp?.timezone, "proxy");
  const locMode = mode(fp?.location, "proxy");
  const langMode = fp?.language ?? "system";
  const env: Environment = { blockLocation: locMode === "block", warnings: [] };

  if (tzMode === "custom" && isTimeZone(fp?.timezoneCustom)) env.timezone = fp!.timezoneCustom!;
  if (langMode === "custom" && LANG_RE.test(fp?.customLanguage ?? "")) env.language = fp!.customLanguage!;

  const needsGeo = !!proxy && (tzMode === "proxy" || locMode === "proxy" || langMode === "proxy");
  if (!needsGeo) return env;

  try {
    const geo = await lookupGeo(proxy!);
    env.place = geo;
    if (tzMode === "proxy") env.timezone = geo.timezone;
    if (locMode === "proxy") env.geolocation = { latitude: geo.latitude, longitude: geo.longitude, accuracy: 100 };
    if (langMode === "proxy" && geo.countryCode) env.language = languageForCountry(geo.countryCode);
  } catch (err) {
    env.warnings.push(
      `Couldn't find where the proxy is (${(err as Error).message}). This profile uses the computer's time zone and location this time.`,
    );
  }
  return env;
};

// ─── DiceCore (Chrome) ───────────────────────────────────────

/**
 * Apply time zone / location / language to every tab, pop-up and iframe — including ones opened later.
 * New targets wait until the values are set, so page scripts never see the real ones.
 */
/** Device identity set on every target together with the environment (see fingerprint.ts) */
export type ChromeIdentity = {
  userAgent: string;
  platform: string;
  acceptLanguage?: string;
  metadata?: Record<string, unknown>;
  screen?: { width: number; height: number; dpr: number };
  cores?: number;
  touch?: boolean;
  /** Android / iOS: pages laid out for the phone's screen (needs `screen`) */
  phone?: PhoneOptions;
  /** extra protection (protection.ts) — runs before any site code in pages, frames and workers */
  protectionScript?: string | null;
  /** the same for workers, with their cores (null = nothing to change) */
  workerScript?: string | null;
  /** the protection script could not be put into a tab or worker — it was closed instead of running without it */
  onProtectionFailed?: (type: string, error: string) => void;
};

const identityOverride = (id: ChromeIdentity) => ({
  userAgent: id.userAgent,
  platform: id.platform,
  ...(id.acceptLanguage ? { acceptLanguage: id.acceptLanguage } : {}),
  ...(id.metadata ? { userAgentMetadata: id.metadata } : {}),
});

/** tests only (DICELOGIN_CDP_TRACE): how each tab and worker arrived and what was set, with times */
export const cdpTrace: string[] = [];
const t0 = Date.now();
const trace = (line: string) => {
  if (process.env.DICELOGIN_CDP_TRACE) cdpTrace.push(`${((Date.now() - t0) / 1000).toFixed(2)}s ${line}`);
};

/** Android / iOS: the frame around the phone is Chrome's DevTools (phoneFrame.ts), which Chrome lists as a tab */
export const isPhoneFrame = (url: string | undefined) => /^devtools:/i.test(url ?? "");

/** tabs and workers DiceLogin has set up and let run (until they close) — tests wait for a new tab to be here */
export const setUpTargets = new Set<string>();

/** per browser: the session each tab was set up on; ready = its settings are in */
type OpenedTab = { sessionId: string; ready: boolean };
const openedTabs = new WeakMap<CdpPipe, Map<string, OpenedTab>>();

/**
 * Open a tab. Chrome loads a tab made with an address before its settings are in, so the site's first script would see
 * this computer's time zone, screen and cores: the tab opens empty, is set up, and only then goes to the address.
 */
export const openTab = async (cdp: CdpPipe, url: string): Promise<string> => {
  const tabs = openedTabs.get(cdp);
  const { targetId } = await cdp.send<{ targetId: string }>("Target.createTarget", { url: tabs ? "about:blank" : url });
  if (!tabs) return targetId; // nothing is set on this browser's tabs
  const end = Date.now() + 30_000;
  while (!tabs.get(targetId)?.ready && Date.now() < end && !cdp.isClosed) await sleep(20);
  const tab = tabs.get(targetId);
  if (!tab?.ready) {
    await cdp.send("Target.closeTarget", { targetId }, 5000).catch(() => undefined);
    throw new Error("The new tab couldn't be set up.");
  }
  if (url !== "about:blank") {
    // the answer comes once the site responds; the tab goes on loading by itself
    void cdp.send("Page.navigate", { url }, 60_000, tab.sessionId).catch(() => undefined);
  }
  return targetId;
};

/** a slow computer may take a while to start a tab's process; never let the tab run without protection */
const PROTECTION_WAIT_MS = 30_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** the functions the protection script may have replaced (protection.ts), for checking that it ran */
const WRAPPED = `(() => {
  const m = (c, k) => { try { const d = Object.getOwnPropertyDescriptor(globalThis[c].prototype, k); return d.value || d.get; } catch { return null; } };
  return [Function.prototype.toString, m("CanvasRenderingContext2D", "getImageData"), m("HTMLCanvasElement", "toDataURL"), m("AudioBuffer", "getChannelData"),
    m("Element", "getBoundingClientRect"), m("WebGLRenderingContext", "readPixels"), m("WebGLRenderingContext", "getParameter"), m("Navigator", "gpu"),
    m("Navigator", "deviceMemory"), m("BatteryManager", "level"), m("NetworkInformation", "rtt"), m("SpeechSynthesis", "getVoices"), m("MediaDevices", "enumerateDevices")];
})()`;

/** pages the protection script runs on (Chrome's own and extension pages don't get it) */
const SITE_URL = /^(https?|file):/i;

export const applyEnvironmentToChrome = async (cdp: CdpPipe, env: Environment, id?: ChromeIdentity) => {
  const needed = env.timezone || env.geolocation || env.language || id;
  if (env.blockLocation) {
    await cdp.send("Browser.setPermission", { permission: { name: "geolocation" }, setting: "denied" }).catch(() => undefined);
  }
  if (!needed) return;

  let phone: PhoneView | undefined;
  const opened = new Map<string, OpenedTab>();
  openedTabs.set(cdp, opened);

  // a tab can be attached twice (found at launch and through auto-attach): the script must run once —
  // twice would undo its own changes
  const scripted = new Set<string>();
  const firstScript = (targetId: string | undefined) => {
    if (!targetId) return true;
    if (scripted.has(targetId)) return false;
    scripted.add(targetId);
    return true;
  };

  // Rarely (seen on slow Windows machines) Chrome starts a new tab's page without the script it accepted.
  // The script always swaps Function.prototype.toString for a Proxy: DevTools sees that, the page can't.
  // A site page found without it is reloaded (the script is in place for the new document); if it's still
  // missing, the tab is closed — the same as when the script can't be put in at all.
  const pageInfo = async (sessionId: string) => {
    const r = await cdp.send<{ result?: { value?: string } }>(
      "Runtime.evaluate",
      { expression: "location.href", returnByValue: true },
      5000,
      sessionId,
    );
    return r.result?.value ?? "";
  };
  // A page may put its own Function.prototype.toString over ours (Angular's zone.js does), so that one alone can't
  // tell: any function that is still ours shows the script ran.
  const protectionRan = async (sessionId: string) => {
    const r = await cdp.send<{ result?: { objectId?: string } }>("Runtime.evaluate", { expression: WRAPPED }, 5000, sessionId);
    const objectId = r.result?.objectId;
    if (!objectId) return true; // couldn't look (the page is changing) — the same as an error
    const got = await cdp.send<{ result?: { name: string; value?: { subtype?: string } }[] }>("Runtime.getProperties", { objectId, ownProperties: true }, 5000, sessionId);
    void cdp.send("Runtime.releaseObject", { objectId }, 5000, sessionId).catch(() => undefined);
    return !!got.result?.some((x) => /^\d+$/.test(x.name) && x.value?.subtype === "proxy");
  };
  const reloadAndWait = async (sessionId: string) => {
    await cdp.send("Page.enable", {}, 5000, sessionId).catch(() => undefined);
    const loaded = new Promise<void>((resolve) => {
      const timer = setTimeout(done, 8000);
      const off = cdp.onEvent((e) => {
        if (e.sessionId === sessionId && e.method === "Page.loadEventFired") done();
      });
      function done() {
        clearTimeout(timer);
        off();
        resolve();
      }
    });
    await cdp.send("Page.reload", {}, 5000, sessionId).catch(() => undefined);
    await loaded;
  };
  /** true = protected (or nothing to check), false = closed. `reregister` puts the script in again before the reload */
  const verifyProtected = async (sessionId: string, targetId: string, tag: string, reregister: () => Promise<void>) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      // the tab's own page, not the empty one it starts with
      let url = "";
      for (let i = 0; i < 40; i++) {
        url = await pageInfo(sessionId).catch(() => "");
        if (url && url !== "about:blank") break;
        await sleep(250);
      }
      if (!SITE_URL.test(url)) return true;
      if (await protectionRan(sessionId).catch(() => true)) return true;
      trace(`${tag} page ran without protection${attempt ? " after a reload: closed" : ": reloaded"}`);
      if (!attempt) {
        await reregister().catch(() => undefined);
        await reloadAndWait(sessionId);
      }
    }
    id?.onProtectionFailed?.("page", "the page started without its protection");
    await cdp.send("Target.closeTarget", { targetId }, 5000).catch(() => undefined);
    return false;
  };

  /** the protection script for each new document of a page; returns Chrome's id for it ("" = failed) */
  const addScript = (sessionId: string, source: string, onFail: (err: string) => void) =>
    cdp.send<{ identifier?: string }>("Page.addScriptToEvaluateOnNewDocument", { source, runImmediately: true }, PROTECTION_WAIT_MS, sessionId).then(
      (r) => r.identifier ?? "",
      (err: Error) => {
        onFail(err.message || "no answer");
        return "";
      },
    );

  const applyTo = async (sessionId: string, type: string, targetId?: string, verify = false, url = "") => {
    const page = type === "page" || type === "iframe" || type === "tab";
    // each setting on its own: one that fails (e.g. a second session on the same tab) never skips the others
    const tag = `${type} ${(targetId ?? "?").slice(0, 6)}`;
    const step = (method: string, params: Record<string, unknown>, ms = 5000) =>
      cdp.send(method, params, ms, sessionId).catch((err: Error) => trace(`${tag} ${method} failed: ${err.message}`));
    // A page's settings are sent together, not one answer at a time: a link that opens a new tab answers them only
    // once it's allowed to run. Chrome takes them in order, so they're all in before the page's own code.
    const sent: Promise<unknown>[] = [];
    const queue = (method: string, params: Record<string, unknown>, ms = PROTECTION_WAIT_MS) => void sent.push(step(method, params, ms));
    // fail closed: without its protection a tab or worker would show the real canvas, graphics card and memory
    let unprotected = "";
    let scriptAdded = false;
    let scriptId = "";
    let dropAlways = false;
    let adding: Promise<void> = Promise.resolve();
    const closeUnprotected = async () => {
      id?.onProtectionFailed?.(type, unprotected);
      if (targetId) await cdp.send("Target.closeTarget", { targetId }, 5000).catch(() => undefined);
    };
    const protect = (method: string, params: Record<string, unknown>) =>
      // (only when Chrome didn't take it — an exception inside the script is not a reason to close a site's worker)
      cdp.send(method, params, PROTECTION_WAIT_MS, sessionId).then(
        () => undefined,
        (err: Error) => {
          unprotected = err.message || "no answer";
        },
      );
    try {
      if (page) {
        // follow this target's own iframes / workers too
        queue("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
        if (env.timezone) queue("Emulation.setTimezoneOverride", { timezoneId: env.timezone });
        if (env.geolocation) queue("Emulation.setGeolocationOverride", env.geolocation);
        if (env.language) queue("Emulation.setLocaleOverride", { locale: env.language });
        if (id) {
          queue("Emulation.setUserAgentOverride", identityOverride(id));
          if (id.screen && phone) {
            // extensions' own pages and pop-ups keep their size
            if (type === "page" && !/^(chrome-extension|devtools):/i.test(url)) {
              const set = await phone.apply(sessionId, targetId, url);
              sent.push(set.done.catch((err: Error) => trace(`${tag} phone screen failed: ${err.message}`)));
            }
          } else if (id.screen) {
            // width/height 0 = keep the real window; only the screen and pixel ratio are reported differently
            queue("Emulation.setDeviceMetricsOverride", {
              width: 0,
              height: 0,
              deviceScaleFactor: id.screen.dpr,
              mobile: false,
              screenWidth: id.screen.width,
              screenHeight: id.screen.height,
            });
          }
          if (id.cores) queue("Emulation.setHardwareConcurrencyOverride", { hardwareConcurrency: id.cores });
          if (id.touch) queue("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
        }
        // the protection script (runs before the page's own code: the target is still paused)
        if (id?.protectionScript && firstScript(targetId)) {
          // tests only: act as if Chrome lost the script (the rare case verifyProtected recovers from);
          // "always:<part of the address>" leaves it out after the reload too (the tab must then close)
          const drop = process.env.DICELOGIN_TEST_DROP_PROTECTION ?? "";
          const always = drop.startsWith("always:");
          const marker = always ? drop.slice("always:".length) : drop;
          if (verify && type === "page" && marker && url.includes(marker)) {
            delete process.env.DICELOGIN_TEST_DROP_PROTECTION;
            dropAlways = always;
            trace(`${tag} test: protection script left out`);
          } else {
            // without this Chrome runs the script only on the tab's first page, not on the ones after it
            queue("Page.enable", {});
            adding = addScript(sessionId, id.protectionScript, (err) => (unprotected = err)).then((got) => void (scriptId = got));
            // refused right away: the tab never runs. No answer yet: it's in the queue ahead of "run" (see `sent`)
            await Promise.race([adding, sleep(300)]);
          }
          scriptAdded = !unprotected;
        }
      } else if (id && (type === "worker" || type === "shared_worker" || type === "service_worker")) {
        // workers have their own navigator
        await step("Network.setUserAgentOverride", { userAgent: id.userAgent, platform: id.platform, ...(id.metadata ? { userAgentMetadata: id.metadata } : {}) });
        // the worker is still paused — the script runs before its own code
        const workerScript = id.workerScript !== undefined ? id.workerScript : id.protectionScript;
        if (workerScript && firstScript(targetId)) await protect("Runtime.evaluate", { expression: workerScript });
      }
    } finally {
      trace(`${tag} ${unprotected ? `closed (${unprotected})` : "resumed"}`);
      if (unprotected && targetId) {
        await closeUnprotected();
      } else {
        const run = step("Runtime.runIfWaitingForDebugger", {});
        await Promise.all([run, ...sent, adding]);
        if (unprotected) {
          await closeUnprotected();
          return;
        }
        const opened = targetId ? openedTabs.get(cdp)?.get(targetId) : undefined;
        if (opened) opened.ready = true;
        if (verify && scriptAdded && targetId && type === "page") {
          // checked in the background: the tab runs on; tests wait for setUpTargets until it's checked
          const source = id!.protectionScript!;
          const reregister = async () => {
            if (dropAlways) {
              trace(`${tag} test: protection script left out again`);
              return;
            }
            // the old registration (if Chrome still has it) goes first: the script must never run twice
            if (scriptId) await cdp.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: scriptId }, 5000, sessionId).catch(() => undefined);
            scriptId = await addScript(sessionId, source, () => undefined);
          };
          void verifyProtected(sessionId, targetId, tag, reregister).then((ok) => ok && setUpTargets.add(targetId));
        } else if (targetId) setUpTargets.add(targetId);
      }
    }
  };

  // tabs open before now (the start page) are handled below and reloaded; auto-attach handles only
  // the ones opened later — one path per tab, so nothing is applied twice or after the reload
  const { targetInfos } = await cdp.send<{ targetInfos: { targetId: string; type: string; url: string; attached: boolean }[] }>("Target.getTargets");
  const existing = targetInfos.filter((x) => x.type === "page" && !isPhoneFrame(x.url));
  const existingIds = new Set(existing.map((t) => t.targetId));
  if (id?.phone && id.screen) phone = await startPhoneView(cdp, id.screen, existing[0]?.targetId, id.phone);

  // a page that was already loading when DiceLogin attached: set it up, then show it again with the values,
  // and wait until the new page has loaded, so nothing reads the old one (without the values / protection)
  const applyAndReload = async (sessionId: string, targetId: string) => {
    await applyTo(sessionId, "page", targetId);
    await reloadAndWait(sessionId);
  };

  const late: Promise<void>[] = [];
  // A second session on a tab (a flow, Cookie Robot, the recorder): the tab has its values and isn't reloaded, but when
  // it goes to another site Chrome takes navigator.platform from the last session — so every one must have it.
  const keepIdentity = (sessionId: string) => {
    if (id) void cdp.send("Emulation.setUserAgentOverride", identityOverride(id), PROTECTION_WAIT_MS, sessionId).catch(() => undefined);
  };
  cdp.onEvent((e) => {
    if (e.method === "Target.targetDestroyed") opened.delete(String(e.params.targetId));
    if (e.method === "Target.detachedFromTarget") phone?.forget(String(e.params.sessionId));
    if (e.method === "Target.targetInfoChanged" && phone) {
      const t = e.params.targetInfo as { targetId?: string; type?: string; url?: string } | undefined;
      if (t?.type === "page" && t.targetId && t.url) phone.navigated(t.targetId, t.url);
    }
    if (e.method === "Target.detachedFromTarget" && e.params.targetId) setUpTargets.delete(String(e.params.targetId));
    if (process.env.DICELOGIN_CDP_TRACE && (e.method === "Target.detachedFromTarget" || e.method === "Target.targetCrashed" || e.method === "Inspector.detached")) {
      trace(`${e.method} ${String(e.params.targetId ?? "").slice(0, 6)} ${String(e.params.reason ?? e.params.status ?? "")}`);
    }
    if (e.method !== "Target.attachedToTarget") return;
    const sessionId = e.params.sessionId as string | undefined;
    const info = e.params.targetInfo as { type?: string; targetId?: string } | undefined;
    if (!sessionId) return;
    trace(
      `attached ${info?.type} ${(info?.targetId ?? "?").slice(0, 6)} waiting=${e.params.waitingForDebugger} parent=${e.sessionId ? "session" : "browser"} url=${String((info as { url?: string } | undefined)?.url ?? "").slice(-40)}`,
    );
    if (isPhoneFrame((info as { url?: string } | undefined)?.url)) {
      // the phone frame (phoneFrame.ts) isn't a site: left as it is
      void cdp.send("Runtime.runIfWaitingForDebugger", {}, 5000, sessionId).catch(() => undefined);
      void cdp.send("Target.detachFromTarget", { sessionId }, 5000).catch(() => undefined);
      return;
    }
    if (info?.targetId && existingIds.has(info.targetId)) {
      // already running — set up and reloaded below
      void cdp.send("Runtime.runIfWaitingForDebugger", {}, 5000, sessionId).catch(() => undefined);
      keepIdentity(sessionId);
      return;
    }
    if (info?.type === "page" && info.targetId) {
      if (opened.has(info.targetId)) return keepIdentity(sessionId);
      opened.set(info.targetId, { sessionId, ready: false });
    }
    // opened between the list above and auto-attach: it wasn't paused, so it may have loaded without the values
    if (info?.type === "page" && info.targetId && e.params.waitingForDebugger === false) {
      trace(`late page ${info.targetId.slice(0, 6)}: set up and reloaded`);
      late.push(applyAndReload(sessionId, info.targetId).catch(() => undefined));
      return;
    }
    void applyTo(sessionId, info?.type ?? "", info?.targetId, true, String((info as { url?: string } | undefined)?.url ?? ""));
  });

  await cdp.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  // the phone frame lays Chrome's own pages out differently: it follows where each tab goes
  if (phone) await cdp.send("Target.setDiscoverTargets", { discover: true }).catch(() => undefined);
  for (const t of existing) {
    try {
      const { sessionId } = await cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId: t.targetId, flatten: true });
      await applyAndReload(sessionId, t.targetId);
    } catch {
      /* closed */
    }
  }
  await Promise.all(late); // the launcher returns only when every open tab has the values
};

// ─── DiceFox (Firefox) ───────────────────────────────────────

/** user.js lines. Stock Firefox can't change its time zone, so only location and language. */
export const firefoxEnvironmentPrefs = (env: Environment): [string, string | number | boolean][] => {
  const prefs: [string, string | number | boolean][] = [];
  if (env.blockLocation) {
    prefs.push(["geo.enabled", false]);
  } else if (env.geolocation) {
    const { latitude, longitude, accuracy } = env.geolocation;
    prefs.push(
      ["geo.provider.network.url", `data:application/json,${JSON.stringify({ location: { lat: latitude, lng: longitude }, accuracy })}`],
      ["geo.provider.ms-windows-location", false],
      ["geo.provider.use_corelocation", false],
      ["geo.provider.use_geoclue", false],
      ["geo.provider.use_gpsd", false],
    );
  }
  if (env.language) {
    // what sites see (navigator.languages, Accept-Language); Firefox’s own menus stay as installed
    prefs.push(["intl.accept_languages", acceptLanguages(env.language).join(", ")]);
  }
  return prefs;
};
