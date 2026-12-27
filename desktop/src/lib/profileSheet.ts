// Profiles from another tool's spreadsheet (AdsPower, Dolphin Anty, GoLogin, Multilogin… or our own template):
// the first row names the columns, each next row is a profile. Column names are matched loosely
// ("Proxy Host", "proxy_host" and "proxyhost" are the same), so most tools' exports work as they are.
import { buildPayload, defaultFormState, normalizeSite, parseProxy, type OS, type ProxyType } from "@/store/createNewProfileStore";
import type { Engine } from "@/constants/engines";

export const SHEET_MAX_PROFILES = 1000;

export type SheetField =
  | "name"
  | "notes"
  | "group"
  | "tags"
  | "os"
  | "browser"
  | "userAgent"
  | "cookie"
  | "proxy"
  | "proxyType"
  | "proxyHost"
  | "proxyPort"
  | "proxyUser"
  | "proxyPass"
  | "site"
  | "username"
  | "password"
  | "totp"
  | "startUrls";

/** Column names each field is known by (lower case, letters and digits only) */
const ALIASES: Record<SheetField, string[]> = {
  name: ["name", "profilename", "profile", "browsername", "envname", "environmentname", "title"],
  notes: ["remark", "remarks", "notes", "note", "comment", "comments", "description"],
  group: ["group", "groupname", "folder", "foldername", "category"],
  tags: ["tags", "tag", "labels", "label"],
  os: ["os", "operatingsystem", "system", "ostype", "platformos", "devicetype"],
  browser: ["browser", "browsertype", "kernel", "engine", "browserkernel", "core"],
  userAgent: ["useragent", "ua", "uastring"],
  cookie: ["cookie", "cookies"],
  proxy: ["proxy", "proxyurl", "proxystring", "proxyline", "proxyaddress", "proxyinfo"],
  proxyType: ["proxytype", "proxyprotocol", "protocol", "proxysoft"],
  proxyHost: ["proxyhost", "proxyip", "proxyserver", "host", "ip", "server"],
  proxyPort: ["proxyport", "port"],
  proxyUser: ["proxyuser", "proxyusername", "proxylogin", "proxyaccount"],
  proxyPass: ["proxypassword", "proxypass", "proxypwd"],
  site: ["domainname", "accountsite", "domain", "platform", "website", "site", "platformurl", "accountplatform"],
  username: ["username", "accountlogin", "login", "account", "user", "email", "accountusername", "platformusername"],
  password: ["password", "pass", "pwd", "accountpassword", "platformpassword"],
  totp: ["fakey", "2fa", "2fakey", "tfa", "tfakey", "totp", "twofactor", "otp", "otpsecret", "2fasecret"],
  startUrls: ["starturl", "starturls", "openurl", "openurls", "urls", "url", "tabs", "startpage", "startpages", "homepage"],
};

export const FIELD_LABEL: Record<SheetField, string> = {
  name: "Name",
  notes: "Notes",
  group: "Group",
  tags: "Tags",
  os: "System",
  browser: "Browser",
  userAgent: "User-agent",
  cookie: "Cookies",
  proxy: "Proxy",
  proxyType: "Proxy type",
  proxyHost: "Proxy host",
  proxyPort: "Proxy port",
  proxyUser: "Proxy user",
  proxyPass: "Proxy password",
  site: "Account site",
  username: "Account login",
  password: "Account password",
  totp: "2FA key",
  startUrls: "Start pages",
};

const key = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Header row → which column holds which field (the first matching column wins) */
export const mapColumns = (header: string[]) => {
  const columns: Partial<Record<SheetField, number>> = {};
  const fields = Object.keys(ALIASES) as SheetField[];
  header.forEach((h, i) => {
    const k = key(h);
    if (!k) return;
    const field = fields.find((f) => columns[f] === undefined && ALIASES[f].includes(k));
    if (field) columns[field] = i;
  });
  return columns;
};

export type SheetProfile = {
  row: number;
  name: string;
  notes: string;
  group: string;
  tags: string[];
  os: OS;
  engine: Engine;
  userAgent: string;
  cookie: string;
  proxy: { type: ProxyType; host: string; port: string; user: string; pass: string } | null;
  account: { site: string; username: string; password: string; totp: string } | null;
  startUrls: string[];
  /** why this row can't be imported (it's left out) */
  error?: string;
};

const osFrom = (text: string): OS | null => {
  const t = text.toLowerCase();
  if (!t.trim()) return null;
  if (/android/.test(t)) return "android";
  if (/iphone|ipad|\bios\b/.test(t)) return "ios";
  if (/mac|os x|darwin/.test(t)) return "mac";
  if (/linux|ubuntu|x11/.test(t)) return "linux";
  if (/win/.test(t)) return "windows";
  return null;
};

const proxyTypeFrom = (text: string): ProxyType | null => {
  const t = text.toLowerCase();
  if (/ssh/.test(t)) return "ssh";
  if (/socks4/.test(t)) return "socks4";
  if (/socks/.test(t)) return "socks5";
  if (/https/.test(t)) return "https";
  if (/http/.test(t)) return "http";
  return null;
};

const list = (text: string) =>
  text
    .split(/[,;|\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Rows (the first is the column names) → profiles, plus the columns that were found */
export const readProfileSheet = (rows: string[][]) => {
  const [header = [], ...body] = rows;
  const columns = mapColumns(header);
  const found = (Object.keys(columns) as SheetField[]).filter((f) => columns[f] !== undefined);
  if (!found.length) {
    return {
      columns,
      found,
      profiles: [] as SheetProfile[],
      error: "The first row should name the columns (like Name, Proxy, Cookie). None were recognised.",
    };
  }
  const cell = (r: string[], f: SheetField) => (columns[f] === undefined ? "" : String(r[columns[f]!] ?? "").trim());

  const profiles = body.slice(0, SHEET_MAX_PROFILES).map((r, i): SheetProfile => {
    const userAgent = cell(r, "userAgent");
    const os = osFrom(cell(r, "os")) ?? osFrom(userAgent) ?? "windows";
    const engine: Engine = /fire|fox|flower|gecko/i.test(cell(r, "browser")) || /firefox\//i.test(userAgent) ? "firefox" : "chromium";

    let proxy: SheetProfile["proxy"] = null;
    let error: string | undefined;
    const typed = proxyTypeFrom(cell(r, "proxyType"));
    const line = cell(r, "proxy");
    const noProxy = /^(none|no proxy|noproxy|direct|-|no)$/i;
    if (line && !noProxy.test(line)) {
      const p = parseProxy(line);
      if (p) proxy = { type: p.type ?? typed ?? "http", host: p.host, port: p.port, user: p.user, pass: p.pass };
      else error = `The proxy "${line.slice(0, 60)}" can't be read`;
    } else if (cell(r, "proxyHost") && !noProxy.test(cell(r, "proxyHost"))) {
      const port = cell(r, "proxyPort");
      if (/^\d{1,5}$/.test(port) && Number(port) <= 65535) {
        proxy = { type: typed ?? "http", host: cell(r, "proxyHost"), port, user: cell(r, "proxyUser"), pass: cell(r, "proxyPass") };
      } else error = "The proxy has no port";
    }

    const site = normalizeSite(cell(r, "site"));
    const account = site ? { site, username: cell(r, "username"), password: cell(r, "password"), totp: cell(r, "totp").replace(/\s+/g, "") } : null;
    const startUrls = list(cell(r, "startUrls")).filter((u) => /^(https?:\/\/)?[\w-]+(\.[\w-]+)+/i.test(u));
    if (!startUrls.length && site) startUrls.push(`https://${site}`);

    return {
      row: i + 2,
      name: cell(r, "name").slice(0, 60) || `Imported ${i + 1}`,
      notes: cell(r, "notes").slice(0, 2000),
      group: cell(r, "group").slice(0, 40),
      tags: list(cell(r, "tags")).map((t) => t.slice(0, 30)).slice(0, 20),
      os,
      engine,
      userAgent,
      cookie: cell(r, "cookie"),
      proxy,
      account,
      startUrls: startUrls.slice(0, 20),
      ...(error ? { error } : {}),
    };
  });
  return { columns, found, profiles, error: undefined, more: Math.max(0, body.length - SHEET_MAX_PROFILES) };
};

/** One sheet profile → the body for POST /profiles (DiceLogin's defaults for everything the sheet doesn't say) */
export const sheetProfilePayload = (p: SheetProfile, groupId: string | null) =>
  buildPayload({
    ...defaultFormState(),
    name: p.name,
    notes: p.notes,
    groupId,
    tags: p.tags,
    cookie: p.cookie,
    engine: p.engine,
    os: p.os,
    // a user-agent for another system than the one asked for would give the profile away
    userAgent: p.userAgent && osFrom(p.userAgent) === p.os ? p.userAgent : "",
    proxyMode: p.proxy ? "custom" : "none",
    proxyType: p.proxy?.type ?? "http",
    proxyHost: p.proxy?.host ?? "",
    proxyPort: p.proxy?.port ?? "",
    proxyUser: p.proxy?.user ?? "",
    proxyPass: p.proxy?.pass ?? "",
    accounts: p.account ? [{ id: `row-${p.row}`, ...p.account }] : [],
    startUrls: p.startUrls.join("\n"),
  });

/** A ready-to-fill template, in the column names this importer knows best */
export const SHEET_TEMPLATE =
  [
    "Name,Group,Tags,Notes,OS,Browser,User-agent,Proxy,Account site,Account login,Account password,2FA key,Start pages,Cookies",
    'Shop 1,Shops,"new, us",,Windows,DiceCore,,socks5://user:pass@1.2.3.4:1080,facebook.com,me@example.com,secret,,https://facebook.com,',
    "Phone 1,,,,Android,DiceCore,,1.2.3.4:8080:user:pass,,,,,,",
  ].join("\n") + "\n";
