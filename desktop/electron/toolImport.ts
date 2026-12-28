// Import profiles straight from another tool's API, as rows for the same preview as a spreadsheet:
// - GoLogin: its cloud API, with the API token from GoLogin's settings (cookies too);
// - AdsPower: its Local API while AdsPower runs on this computer (cookies too, one profile a second).
// Fields as their API references show them; anything missing is simply left out.
import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from "electron";
import { isTrustedSender } from "./origins";

export const TOOL_HEADER = [
  "name",
  "notes",
  "group",
  "tags",
  "os",
  "user agent",
  "proxy type",
  "proxy host",
  "proxy port",
  "proxy user",
  "proxy password",
  "domain name",
  "username",
  "password",
  "fakey",
  "cookies",
];
const MAX = 1000;

type Row = Partial<Record<(typeof TOOL_HEADER)[number], string>>;
const toRow = (r: Row) => TOOL_HEADER.map((h) => r[h] ?? "");
const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

// ─── GoLogin ─────────────────────────────────────────────────

type GoProxy = { mode?: string; host?: string; port?: number | string; username?: string; password?: string };
export type GoProfile = {
  id: string;
  name?: string;
  notes?: string;
  tags?: string[];
  folders?: string[];
  os?: string | { type?: string };
  navigator?: { userAgent?: string; platform?: string };
  proxy?: GoProxy | null;
  proxyType?: string;
  host?: string;
  port?: number | string;
};

/** GoLogin's own proxies (gologin, tor, geolocation) can't be taken along */
const GO_PROXY_TYPES = new Set(["http", "https", "socks4", "socks5"]);

export const gologinProxy = (p: GoProfile): GoProxy | null => {
  const mode = (p.proxy?.mode ?? p.proxyType ?? "").toLowerCase();
  const host = p.proxy?.host ?? p.host;
  if (!GO_PROXY_TYPES.has(mode) || !host) return null;
  return { mode, host, port: p.proxy?.port ?? p.port, username: p.proxy?.username, password: p.proxy?.password };
};

export const gologinRow = (p: GoProfile, cookies?: unknown[]) => {
  const proxy = gologinProxy(p);
  const os = typeof p.os === "string" ? p.os : (p.os?.type ?? p.navigator?.platform ?? "");
  return toRow({
    name: s(p.name),
    notes: s(p.notes),
    group: s(p.folders?.[0]),
    tags: (p.tags ?? []).join(", "),
    // GoLogin writes win / mac / lin / android
    os: os === "lin" ? "linux" : os,
    "user agent": s(p.navigator?.userAgent),
    ...(proxy
      ? { "proxy type": s(proxy.mode), "proxy host": s(proxy.host), "proxy port": s(proxy.port), "proxy user": s(proxy.username), "proxy password": s(proxy.password) }
      : {}),
    cookies: cookies?.length ? JSON.stringify(cookies) : "",
  });
};

const getJson = async (url: string, init: RequestInit & { what: string }) => {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new Error(`${init.what} didn't answer. Check the internet connection${init.what === "AdsPower" ? " and that AdsPower is open" : ""}.`);
  }
  if (res.status === 401 || res.status === 403) throw new Error(`${init.what} refused the token. Copy it again from ${init.what}'s settings.`);
  if (res.status === 429) throw new Error(`${init.what} asks to slow down. Try again in a minute.`);
  if (!res.ok) throw new Error(`${init.what} answered ${res.status}.`);
  return res.json() as Promise<Record<string, unknown>>;
};

export const fetchGologin = async (token: string, withCookies: boolean, progress: (text: string) => void) => {
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const base = "https://api.gologin.com";
  const profiles: GoProfile[] = [];
  for (let page = 1; profiles.length < MAX; page++) {
    const data = (await getJson(`${base}/browser/v2?page=${page}`, { headers, what: "GoLogin" })) as { profiles?: GoProfile[]; allProfilesCount?: number };
    const got = data.profiles ?? [];
    profiles.push(...got);
    progress(`Read ${profiles.length} of ${data.allProfilesCount ?? profiles.length} profiles…`);
    if (!got.length || profiles.length >= (data.allProfilesCount ?? 0)) break;
  }
  const rows: string[][] = [TOOL_HEADER];
  for (const [i, p] of profiles.slice(0, MAX).entries()) {
    // the list may leave out the proxy's password: the profile itself has it
    let full = p;
    if (gologinProxy(p) && p.proxy?.password === undefined) {
      full = { ...p, ...((await getJson(`${base}/browser/${encodeURIComponent(p.id)}`, { headers, what: "GoLogin" }).catch(() => ({}))) as GoProfile) };
    }
    let cookies: unknown[] | undefined;
    if (withCookies) {
      progress(`Cookies ${i + 1} of ${profiles.length}…`);
      cookies = (await getJson(`${base}/browser/${encodeURIComponent(p.id)}/cookies`, { headers, what: "GoLogin" }).catch(() => [])) as unknown as unknown[];
      if (!Array.isArray(cookies)) cookies = undefined;
    }
    rows.push(gologinRow(full, cookies));
  }
  return { name: `GoLogin (${rows.length - 1} profiles)`, rows };
};

// ─── AdsPower ────────────────────────────────────────────────

export type AdsProfile = {
  profile_id?: string;
  user_id?: string;
  profile_no?: string | number;
  serial_number?: string | number;
  name?: string;
  remark?: string;
  group_name?: string;
  /** the account's site (not the system) */
  platform?: string;
  domain_name?: string;
  username?: string;
  password?: string;
  fakey?: string;
  user_proxy_config?: { proxy_soft?: string; proxy_type?: string; proxy_host?: string; proxy_port?: string | number; proxy_user?: string; proxy_password?: string };
};

export const adspowerRow = (p: AdsProfile, cookies?: unknown[]) => {
  const c = p.user_proxy_config;
  const proxy = c && c.proxy_soft !== "no_proxy" && c.proxy_host ? c : null;
  const no = s(p.profile_no ?? p.serial_number);
  return toRow({
    name: s(p.name) || (no ? `AdsPower ${no}` : ""),
    notes: s(p.remark),
    group: s(p.group_name),
    ...(proxy
      ? { "proxy type": s(proxy.proxy_type), "proxy host": s(proxy.proxy_host), "proxy port": s(proxy.proxy_port), "proxy user": s(proxy.proxy_user), "proxy password": s(proxy.proxy_password) }
      : {}),
    "domain name": s(p.platform ?? p.domain_name),
    username: s(p.username),
    password: s(p.password),
    fakey: s(p.fakey),
    cookies: cookies?.length ? JSON.stringify(cookies) : "",
  });
};

export const fetchAdspower = async (apiKey: string, port: number, withCookies: boolean, progress: (text: string) => void) => {
  const base = `http://127.0.0.1:${port}`;
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) };
  const ok = (d: Record<string, unknown>) => {
    if (d.code !== 0) throw new Error(`AdsPower: ${s(d.msg) || "the request failed"}`);
    return (d.data ?? {}) as { list?: AdsProfile[] };
  };
  const profiles: AdsProfile[] = [];
  // v2 (newer AdsPower, with the proxy); v1 for older ones
  let v2 = true;
  for (let page = 1; profiles.length < MAX; page++) {
    let list: AdsProfile[];
    if (v2) {
      try {
        list = ok(await getJson(`${base}/api/v2/browser-profile/list`, { method: "POST", headers, body: JSON.stringify({ page, limit: 100 }), what: "AdsPower" })).list ?? [];
      } catch (err) {
        if (page > 1 || /refused|didn't answer/.test((err as Error).message)) throw err;
        v2 = false;
        page = 0;
        continue;
      }
    } else {
      list = ok(await getJson(`${base}/api/v1/user/list?page=${page}&page_size=100`, { headers, what: "AdsPower" })).list ?? [];
    }
    profiles.push(...list);
    progress(`Read ${profiles.length} profiles…`);
    if (list.length < 100) break;
    await new Promise((r) => setTimeout(r, 1100)); // AdsPower allows about one call a second
  }
  const rows: string[][] = [TOOL_HEADER];
  for (const [i, p] of profiles.slice(0, MAX).entries()) {
    let cookies: unknown[] | undefined;
    const id = p.profile_id ?? p.user_id;
    if (withCookies && id) {
      progress(`Cookies ${i + 1} of ${profiles.length}…`);
      await new Promise((r) => setTimeout(r, 1100));
      try {
        // the cookies come as JSON written in a string
        const d = ok(await getJson(`${base}/api/v2/browser-profile/cookies?profile_id=${encodeURIComponent(id)}`, { headers, what: "AdsPower" })) as { cookies?: string };
        const parsed = d.cookies ? JSON.parse(d.cookies) : [];
        cookies = Array.isArray(parsed) ? parsed : undefined;
      } catch {
        cookies = undefined;
      }
    }
    rows.push(adspowerRow(p, cookies));
  }
  return { name: `AdsPower (${rows.length - 1} profiles)`, rows };
};

// ─── IPC ─────────────────────────────────────────────────────

export function registerToolImport() {
  ipcMain.handle("import:from-tool", async (event: IpcMainInvokeEvent, raw: unknown) => {
    if (!isTrustedSender(event)) return { ok: false, error: "Not allowed." };
    const o = (raw ?? {}) as { tool?: string; token?: string; port?: number; cookies?: boolean };
    const token = s(o.token).trim().slice(0, 4000);
    const win = BrowserWindow.fromWebContents(event.sender);
    const progress = (text: string) => win?.webContents.send("import:progress", text);
    try {
      if (o.tool === "gologin") {
        if (!token) throw new Error("Paste the API token from GoLogin (Settings → API).");
        return { ok: true, data: await fetchGologin(token, o.cookies === true, progress) };
      }
      if (o.tool === "adspower") {
        const port = Number.isInteger(o.port) && o.port! > 0 && o.port! < 65536 ? o.port! : 50325;
        return { ok: true, data: await fetchAdspower(token, port, o.cookies === true, progress) };
      }
      throw new Error("Unknown tool.");
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  });
}
