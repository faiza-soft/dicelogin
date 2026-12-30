import { create } from "zustand";
import api from "@/lib/api";
import { AUTO_POOL, ENGINES, type Engine } from "@/constants/engines";

// ─── Types ───────────────────────────────────────────────────
export type OS = "windows" | "mac" | "linux" | "android" | "ios";
export type ProxyType = "http" | "https" | "socks5" | "socks4" | "ssh";
export type WebRtcMode = "protect" | "public_only" | "default";

export type Account = {
  id: string;
  site: string; // domain, e.g. "facebook.com"
  username: string;
  password: string;
  totp: string; // 2FA secret (optional)
};

type FormState = {
  name: string;
  notes: string;
  /** null = No group */
  groupId: string | null;
  tags: string[];
  /** Imported cookie — normalize করা JSON; "" = নেই */
  cookie: string;
  engine: Engine;
  engineVersion: "auto" | string; // "146"
  os: OS;
  userAgent: string;
  proxyMode: "none" | "custom" | "saved";
  /** Proxies page থেকে বাছা proxy (proxyMode === "saved") */
  savedProxyId: string | null;
  proxyType: ProxyType;
  proxyHost: string;
  proxyPort: string;
  proxyUser: string;
  proxyPass: string;
  accounts: Account[];
  startUrls: string; // one per line
  webrtc: WebRtcMode;
  languageMode: LanguageMode;
  language: string; // BCP-47, e.g. "en-US"
  /** proxy = the proxy country’s time zone (looked up when the profile opens) */
  timezoneMode: TimezoneMode;
  timezone: string; // IANA, e.g. "Europe/Berlin"
  locationMode: LocationMode;
  /** cleared after the browser closes */
  clearOnClose: ClearMode;
  /** keep sign-ins and site data in the cloud */
  cloudSync: boolean;
  /** saved proxies tried in order if the profile's proxy doesn't answer */
  backupProxyIds: string[];
  /** bookmarks, startup, colour, downloads, privacy toggles (Customize) */
  browserPrefs: BrowserPrefsForm;
  /** extra protection (experimental) */
  protection: ProtectionForm;
  /** the saved profile already had protection settings (keep sending them, so its seed stays) */
  protectionSaved: boolean;
  /** a new profile whose protection nobody has chosen yet: on for DiceCore, off for DiceFox */
  protectionAuto: boolean;
  screenMode: "real" | "custom";
  screenSize: string; // "1920x1080"
  screenDpr: string; // "1", "1.25" …
  cpuMode: "real" | "custom";
  cpuCores: string;
  dnt: "default" | "on" | "off";
  mediaAllowed: boolean;
  fonts: "real" | "standard";
  /** Android / iOS: open as a phone */
  mobileView: boolean;
};

export type ClearMode = "none" | "cookies" | "cache" | "all";

export type LanguageMode = "proxy" | "system" | "custom";
export type TimezoneMode = "proxy" | "system" | "custom";
export type LocationMode = "proxy" | "block" | "system";

/** GET /api/profiles/:id-এর যে অংশ form-এ লাগে */
export type ApiProfile = {
  id: string;
  name: string;
  remark: string | null;
  groupId: string | null;
  tags: string[];
  cookie: string | null;
  browserType: string;
  browserVersion: number;
  versionMode: string;
  os: string;
  userAgent: string;
  proxy: {
    setting: string;
    type: string;
    host: string | null;
    port: number | null;
    username: string | null;
    password: string | null;
    savedProxyId: string | null;
  } | null;
  platforms: { platformKey: string; username: string; password: string; twoFAKey: string; order: number }[];
  tabs: { url: string; order: number }[];
  fingerprint: {
    webrtc: string;
    language: string;
    customLanguage: string;
    timezone?: string;
    timezoneCustom?: string | null;
    location?: string;
    screenResolution?: string;
    customResolutionValue?: string;
    cpuMode?: string;
    cpuCore?: string;
    doNotTrack?: string;
    mediaDeviceEnabled?: boolean;
    fonts?: string;
    mobileView?: boolean;
  } | null;
  clearOnClose?: string;
  cloudSync?: boolean;
  backupProxyIds?: string[];
  browserPrefs?: Partial<BrowserPrefsForm> | null;
  protection?: Partial<ProtectionForm> | null;
};

/** Template settings — the same shape the form sends to the backend (no cookies or passwords) */
export type ProfileSettings = {
  remark?: string;
  groupId?: string | null;
  tags?: string[];
  clearOnClose?: string;
  cloudSync?: boolean;
  browserPrefs?: Partial<BrowserPrefsForm> | null;
  protection?: Partial<ProtectionForm> | null;
  os: { type: string; version: string | number };
  browser: { type: string; version: number; versionMode: string };
  userAgent: string;
  proxy?: { setting: string; type: string; savedProxyId?: string | null; host?: string; port?: number } | null;
  platforms?: { platformKey: string; username?: string; password?: string; tfaKey?: string | null; sortOrder?: number }[];
  tabs?: ({ url: string; sortOrder?: number } | string)[];
  fingerprint?: ApiProfile["fingerprint"];
};

type Store = FormState & {
  /** edit mode — null হলে নতুন profile */
  editingId: string | null;
  loadProfile: (p: ApiProfile) => void;
  /** New profile → “Start from template” */
  applyTemplate: (t: ProfileSettings) => void;
  set: (patch: Partial<FormState>) => void;
  regenerateUserAgent: () => void;
  addAccount: () => void;
  updateAccount: (id: string, patch: Partial<Account>) => void;
  removeAccount: (id: string) => void;
  reset: () => void;
  submitProfile: () => Promise<void>;
};

// ─── User-Agent ──────────────────────────────────────────────
const OS_TOKENS: Record<OS, string> = {
  windows: "Windows NT 10.0; Win64; x64",
  mac: "Macintosh; Intel Mac OS X 10_15_7",
  linux: "X11; Linux x86_64",
  android: "Linux; Android 14; Pixel 8",
  ios: "iPhone; CPU iPhone OS 17_4 like Mac OS X",
};

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

export const buildUA = (engine: Engine, os: OS, version: "auto" | string): string => {
  const major = version === "auto" ? pick(ENGINES[engine].versions.slice(0, AUTO_POOL)) : Number(version);
  const osStr = OS_TOKENS[os];

  if (engine === "chromium") {
    // like real Chrome: only the major version is told, the rest is always 0.0.0
    const full = `${major}.0.0.0`;
    if (os === "android")
      return `Mozilla/5.0 (${osStr}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${full} Mobile Safari/537.36`;
    if (os === "ios")
      return `Mozilla/5.0 (${osStr}) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/${full} Mobile/15E148 Safari/604.1`;
    return `Mozilla/5.0 (${osStr}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${full} Safari/537.36`;
  }
  if (os === "android") return `Mozilla/5.0 (Android 14; Mobile; rv:${major}.0) Gecko/${major}.0 Firefox/${major}.0`;
  if (os === "ios")
    return `Mozilla/5.0 (${osStr}) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/${major}.0 Mobile/15E148 Safari/604.1`;
  return `Mozilla/5.0 (${osStr}; rv:${major}.0) Gecko/20100101 Firefox/${major}.0`;
};

export const versionFromUA = (ua: string): number | null => {
  const m = ua.match(/(?:Chrome|CriOS|Firefox|FxiOS)\/(\d+)/);
  return m ? Number(m[1]) : null;
};

const DEFAULT_OS_VERSION: Record<OS, string> = {
  windows: "11",
  mac: "15",
  linux: "ubuntu-24.04",
  android: "14",
  ios: "17",
};

// ─── Browser customization ───────────────────────────────────
export type BrowserPrefsForm = {
  bookmarks: { name: string; url: string; folder: string }[];
  startup: "pages" | "continue";
  homepage: string | null;
  themeColor: string | null;
  downloadDir: string | null;
  askWhereToSave: boolean;
  thirdPartyCookies: "default" | "block";
  savePasswords: boolean;
  translate: boolean;
  notifications: "ask" | "allow" | "block";
  popups: "block" | "allow";
};

export const DEFAULT_BROWSER_PREFS: BrowserPrefsForm = {
  bookmarks: [],
  startup: "pages",
  homepage: null,
  themeColor: null,
  downloadDir: null,
  askWhereToSave: false,
  thirdPartyCookies: "default",
  savePasswords: true,
  translate: true,
  notifications: "ask",
  popups: "block",
};

/** A new profile starts with the sites people use most on its bookmarks bar (they can remove them) */
export const POPULAR_BOOKMARKS: BrowserPrefsForm["bookmarks"] = [
  ["Google", "https://www.google.com/"],
  ["Facebook", "https://www.facebook.com/"],
  ["YouTube", "https://www.youtube.com/"],
  ["Instagram", "https://www.instagram.com/"],
  ["TikTok", "https://www.tiktok.com/"],
  ["X", "https://x.com/"],
  ["LinkedIn", "https://www.linkedin.com/"],
  ["Amazon", "https://www.amazon.com/"],
  ["PayPal", "https://www.paypal.com/"],
  ["Discord", "https://discord.com/app"],
  ["Gmail", "https://mail.google.com/"],
  ["Outlook", "https://outlook.live.com/"],
].map(([name, url]) => ({ name, url, folder: "" }));

const NEW_PROFILE_BROWSER_PREFS: BrowserPrefsForm = { ...DEFAULT_BROWSER_PREFS, bookmarks: POPULAR_BOOKMARKS };

/** This computer's system — new profiles start with it, so fonts and graphics match what the profile says */
export const hostProfileOs = (): OS => {
  if (typeof navigator === "undefined") return "windows";
  const p = navigator.platform.toLowerCase();
  return p.startsWith("mac") ? "mac" : p.startsWith("linux") ? "linux" : "windows";
};

// ─── Extra protection (experimental) ─────────────────────────
export type ProtectionForm = {
  enabled: boolean;
  canvas: boolean;
  webglImage: boolean;
  audio: boolean;
  clientRects: boolean;
  webgl: "real" | "masked";
  webgpu: "auto" | "real" | "hide";
  deviceMemory: 0.5 | 1 | 2 | 4 | 8 | null;
  battery: "real" | "desktop";
  mediaDevices: { audioinput: number; audiooutput: number; videoinput: number } | null;
  network: "real" | "masked";
  voices: "real" | "os";
};

export const DEFAULT_PROTECTION: ProtectionForm = {
  enabled: false,
  canvas: true,
  // sites that check for changed values notice this one first
  webglImage: false,
  audio: true,
  clientRects: true,
  webgl: "real",
  webgpu: "auto",
  deviceMemory: null,
  battery: "real",
  mediaDevices: null,
  network: "real",
  voices: "os",
};

/** New profiles start with it on; saved ones, templates and duplicates stay as they are */
const NEW_PROFILE_PROTECTION: ProtectionForm = { ...DEFAULT_PROTECTION, enabled: true };

export const protectionOn = (s: Pick<FormState, "protection" | "protectionAuto" | "engine">) => s.protection.enabled && !(s.protectionAuto && s.engine === "firefox");

const withoutSeed = (p: unknown): Partial<ProtectionForm> => {
  if (!p || typeof p !== "object") return {};
  const copy = { ...(p as Record<string, unknown>) };
  delete copy.seed;
  delete copy.noise; // the server keeps it with the seed
  return copy as Partial<ProtectionForm>;
};

// ─── Proxy string parser ─────────────────────────────────────
/**
 * একটা লাইন থেকে proxy বের করে:
 *  socks5://user:pass@host:port · http://host:port · host:port · host:port:user:pass · user:pass@host:port
 */
export const parseProxy = (
  raw: string,
): { type?: ProxyType; host: string; port: string; user: string; pass: string } | null => {
  let s = raw.trim();
  if (!s) return null;
  let type: ProxyType | undefined;
  const scheme = s.match(/^(https?|socks5h?|socks4a?|ssh):\/\//i);
  if (scheme) {
    const t = scheme[1].toLowerCase();
    type = t.startsWith("socks4") ? "socks4" : t.startsWith("socks") ? "socks5" : (t as ProxyType);
    s = s.slice(scheme[0].length);
  }
  let user = "";
  let pass = "";
  const at = s.lastIndexOf("@");
  if (at !== -1) {
    [user, pass = ""] = s.slice(0, at).split(":");
    s = s.slice(at + 1);
  }
  const parts = s.split(":");
  if (parts.length < 2) return null;
  const [host, port, u, ...rest] = parts;
  if (!host || !/^\d{1,5}$/.test(port) || Number(port) > 65535) return null;
  if (!user && u) {
    user = u;
    pass = rest.join(":"); // password-এ ":" থাকতে পারে
  }
  return { type, host, port, user: safeDecode(user), pass: safeDecode(pass) };
};

/**
 * A whole proxy line typed or pasted into the Server box ("host:port:user:pass", "socks5://user:pass@host:port" …)
 * → its parts; null when it's just a host name (host names never contain ":").
 */
export const splitProxyLine = (value: string) => {
  const v = value.trim();
  if (!v.includes(":")) return null;
  const parsed = parseProxy(v);
  return parsed && parsed.host && parsed.port ? parsed : null;
};

/** লেখার মাঝপথে ভাঙা "%" থাকলেও throw না করে যেমন আছে তেমন */
const safeDecode = (v: string) => {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
};

/** "Facebook.com/login" → "facebook.com" */
export const normalizeSite = (site: string) =>
  site.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];

// ─── Store ───────────────────────────────────────────────────
// UA খালি থাকে — mount-এর পর client-এ তৈরি হয় (server/client random mismatch এড়াতে)
const initialState: FormState = {
  name: "",
  notes: "",
  engine: "chromium",
  engineVersion: "auto",
  os: "windows",
  userAgent: "",
  proxyMode: "none",
  savedProxyId: null,
  groupId: null,
  tags: [],
  cookie: "",
  proxyType: "http",
  proxyHost: "",
  proxyPort: "",
  proxyUser: "",
  proxyPass: "",
  accounts: [],
  startUrls: "",
  webrtc: "protect",
  languageMode: "proxy",
  language: "en-US",
  timezoneMode: "proxy",
  timezone: "UTC",
  locationMode: "proxy",
  clearOnClose: "none",
  cloudSync: true,
  backupProxyIds: [],
  browserPrefs: NEW_PROFILE_BROWSER_PREFS,
  protection: NEW_PROFILE_PROTECTION,
  protectionSaved: false,
  protectionAuto: true,
  screenMode: "real",
  screenSize: "1920x1080",
  screenDpr: "1",
  cpuMode: "real",
  cpuCores: "8",
  dnt: "default",
  mediaAllowed: true,
  fonts: "real",
  mobileView: true,
};

const uid = () => Math.random().toString(36).slice(2, 10);

const OS_VALUES: OS[] = ["windows", "mac", "linux", "android", "ios"];
const PROXY_TYPES: ProxyType[] = ["http", "https", "socks5", "socks4", "ssh"];
const WEBRTC_VALUES: WebRtcMode[] = ["protect", "public_only", "default"];
const CLEAR_VALUES: ClearMode[] = ["none", "cookies", "cache", "all"];

export const useProfileStore = create<Store>((set, get) => ({
  ...initialState,
  editingId: null,

  loadProfile: (p) => {
    const engine: Engine = p.browserType === "firefox" ? "firefox" : "chromium";
    const fp = p.fingerprint;
    set({
      ...initialState,
      editingId: p.id,
      name: p.name ?? "",
      notes: p.remark ?? "",
      groupId: p.groupId ?? null,
      tags: p.tags ?? [],
      cookie: p.cookie ?? "",
      engine,
      engineVersion: p.versionMode === "manual" ? String(p.browserVersion) : "auto",
      os: OS_VALUES.includes(p.os as OS) ? (p.os as OS) : "windows",
      userAgent: p.userAgent ?? "",
      proxyMode: p.proxy?.savedProxyId ? "saved" : p.proxy?.host ? "custom" : "none",
      savedProxyId: p.proxy?.savedProxyId ?? null,
      proxyType: PROXY_TYPES.includes(p.proxy?.type as ProxyType) ? (p.proxy!.type as ProxyType) : "http",
      proxyHost: p.proxy?.host ?? "",
      proxyPort: p.proxy?.port ? String(p.proxy.port) : "",
      proxyUser: p.proxy?.username ?? "",
      proxyPass: p.proxy?.password ?? "",
      accounts: [...p.platforms]
        .sort((a, b) => a.order - b.order)
        .map((a) => ({ id: uid(), site: a.platformKey, username: a.username, password: a.password, totp: a.twoFAKey })),
      startUrls: [...p.tabs]
        .sort((a, b) => a.order - b.order)
        .map((t) => t.url)
        .join("\n"),
      webrtc: WEBRTC_VALUES.includes(fp?.webrtc as WebRtcMode) ? (fp!.webrtc as WebRtcMode) : "protect",
      languageMode: fp?.language === "custom" || fp?.language === "proxy" ? fp.language : "system",
      language: fp?.customLanguage || "en-US",
      // old profiles store "BasedOnIP" (= match the proxy)
      timezoneMode: fp?.timezone === "system" || fp?.timezone === "custom" ? fp.timezone : "proxy",
      timezone: fp?.timezoneCustom || "UTC",
      locationMode: fp?.location === "block" || fp?.location === "system" ? fp.location : "proxy",
      clearOnClose: CLEAR_VALUES.includes(p.clearOnClose as ClearMode) ? (p.clearOnClose as ClearMode) : "none",
      cloudSync: p.cloudSync !== false,
      backupProxyIds: p.backupProxyIds ?? [],
      browserPrefs: { ...DEFAULT_BROWSER_PREFS, ...(p.browserPrefs ?? {}) },
      protection: { ...DEFAULT_PROTECTION, ...withoutSeed(p.protection) },
      protectionSaved: !!p.protection,
      protectionAuto: false,
      // old profiles store "Predefined" / "Custom" (never applied) — they mean the real values
      screenMode: fp?.screenResolution === "custom" ? "custom" : "real",
      screenSize: (fp?.customResolutionValue ?? "1920x1080").split("@")[0],
      screenDpr: (fp?.customResolutionValue ?? "").split("@")[1] ?? "1",
      cpuMode: fp?.cpuMode === "custom" ? "custom" : "real",
      cpuCores: /^\d+$/.test(fp?.cpuCore ?? "") ? fp!.cpuCore! : "8",
      dnt: fp?.doNotTrack === "on" || fp?.doNotTrack === "off" ? fp.doNotTrack : "default",
      mediaAllowed: fp?.mediaDeviceEnabled !== false,
      fonts: fp?.fonts === "standard" ? "standard" : "real",
      mobileView: fp?.mobileView !== false,
    });
  },

  applyTemplate: (t) => {
    const state = get();
    get().loadProfile({
      id: "",
      name: "",
      remark: t.remark ?? "",
      groupId: t.groupId ?? null,
      tags: t.tags ?? [],
      cookie: null,
      browserType: t.browser?.type ?? "chromium",
      browserVersion: t.browser?.version ?? 146,
      versionMode: t.browser?.versionMode ?? "auto",
      os: t.os?.type ?? "windows",
      userAgent: t.userAgent ?? "",
      proxy: t.proxy?.savedProxyId
        ? { setting: "saved", type: t.proxy.type, host: null, port: null, username: null, password: null, savedProxyId: t.proxy.savedProxyId }
        : null,
      platforms: (t.platforms ?? []).map((p, i) => ({
        platformKey: p.platformKey,
        username: p.username ?? "",
        password: p.password ?? "",
        twoFAKey: p.tfaKey ?? "",
        order: p.sortOrder ?? i,
      })),
      tabs: (t.tabs ?? []).map((x, i) => (typeof x === "string" ? { url: x, order: i } : { url: x.url, order: x.sortOrder ?? i })),
      fingerprint: t.fingerprint ?? null,
      clearOnClose: t.clearOnClose,
      cloudSync: t.cloudSync,
      browserPrefs: t.browserPrefs,
      protection: t.protection,
    });
    // a template starts a new profile — keep the name the user may have typed
    set({ editingId: null, name: state.name });
  },

  set: (patch) => {
    const next = { ...get(), ...patch };
    // engine / version / OS বদলালে UA নতুন করে তৈরি হয়
    const uaChanged = "engine" in patch || "engineVersion" in patch || "os" in patch;
    set(uaChanged ? { ...patch, userAgent: buildUA(next.engine, next.os, next.engineVersion) } : patch);
  },

  regenerateUserAgent: () => {
    const s = get();
    set({ userAgent: buildUA(s.engine, s.os, s.engineVersion) });
  },

  addAccount: () =>
    set((s) => ({ accounts: [...s.accounts, { id: uid(), site: "", username: "", password: "", totp: "" }] })),
  updateAccount: (id, patch) =>
    set((s) => ({ accounts: s.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
  removeAccount: (id) => set((s) => ({ accounts: s.accounts.filter((a) => a.id !== id) })),

  reset: () => set({ ...initialState, os: hostProfileOs(), editingId: null }),

  submitProfile: async () => {
    const s = get();
    const payload = buildPayload(s);
    if (s.editingId) await api.patch(`/profiles/${s.editingId}`, payload);
    else await api.post("/profiles", payload);
  },
}));

/** Form → what the backend stores (also used for templates and “create many”) */
export const buildPayload = (s: FormState) => {
    const userAgent = s.userAgent || buildUA(s.engine, s.os, s.engineVersion);

    const tabs = s.startUrls
      .split("\n")
      .map((u) => u.trim())
      .filter(Boolean)
      .map((u) => (/^https?:\/\//i.test(u) ? u : `https://${u}`))
      .map((url, i) => ({ url, sortOrder: i + 1 }));

    const payload = {
      name: s.name.trim(),
      remark: s.notes.trim(),
      groupId: s.groupId,
      tags: s.tags,
      cookie: s.cookie || null,
      os: { type: s.os, version: DEFAULT_OS_VERSION[s.os] },
      browser: {
        type: s.engine,
        version: versionFromUA(userAgent) ?? ENGINES[s.engine].versions[0],
        versionMode: s.engineVersion === "auto" ? "auto" : "manual",
      },
      userAgent,
      proxy:
        s.proxyMode === "saved" && s.savedProxyId
          ? { setting: "saved", type: s.proxyType, savedProxyId: s.savedProxyId }
          : s.proxyMode !== "custom" || !s.proxyHost
          ? null
          : {
              setting: "custom",
              type: s.proxyType,
              host: s.proxyHost.trim(),
              port: Number(s.proxyPort),
              username: s.proxyUser || null,
              password: s.proxyPass || null,
              ipChecker: "ip-api",
            },
      platforms: s.accounts
        .filter((a) => normalizeSite(a.site))
        .map((a, i) => ({
          platformKey: normalizeSite(a.site),
          username: a.username,
          password: a.password,
          tfaKey: a.totp || null,
          sortOrder: i + 1,
        })),
      tabs,
      // Launch-এ যা সত্যিই প্রয়োগ হয় (desktop launcher): WebRTC, ভাষা, time zone, location
      fingerprint: {
        webrtc: s.webrtc,
        language: s.languageMode,
        customLanguage: s.languageMode === "custom" ? s.language : "",
        timezone: s.timezoneMode,
        timezoneCustom: s.timezoneMode === "custom" ? s.timezone : null,
        location: s.locationMode,
        screenResolution: s.screenMode,
        ...(s.screenMode === "custom" ? { customResolutionValue: s.screenDpr === "1" ? s.screenSize : `${s.screenSize}@${s.screenDpr}` } : {}),
        cpuMode: s.cpuMode,
        ...(s.cpuMode === "custom" ? { cpuCore: s.cpuCores } : {}),
        doNotTrack: s.dnt,
        mediaDeviceEnabled: s.mediaAllowed,
        fonts: s.fonts,
        mobileView: s.mobileView,
      },
      clearOnClose: s.clearOnClose,
      cloudSync: s.cloudSync,
      backupProxyIds: s.proxyMode === "none" ? [] : s.backupProxyIds,
      // nothing changed from the defaults → nothing to write into the browser
      browserPrefs: JSON.stringify(s.browserPrefs) === JSON.stringify(DEFAULT_BROWSER_PREFS) ? null : s.browserPrefs,
      // never turned on → nothing; otherwise the settings (the server keeps the profile's seed)
      protection: protectionOn(s) || s.protectionSaved ? s.protection : null,
    };
    return payload;
};

export const defaultFormState = (): FormState => ({ ...initialState });
