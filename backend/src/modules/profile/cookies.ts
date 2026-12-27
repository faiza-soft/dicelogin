// Cookie import — browser extension / tool-এর export থেকে একই রকম list বানানো।
// যেসব format চলে:
//   • JSON array — Cookie-Editor, EditThisCookie, Puppeteer (name, value, domain, path,
//     expirationDate | expires | expiry, httpOnly, secure, sameSite, hostOnly)
//   • JSON object { cookies: [...] } — Playwright storageState
//   • Netscape cookies.txt (tab দিয়ে আলাদা ৭টা কলাম; "#HttpOnly_" prefix)
//   • উপরের যেকোনো JSON base64 করে লেখা (কিছু tool এভাবে cookie দেয়)
// সংরক্ষণ হয় normalize করা JSON (StoredCookie[]) — launcher সরাসরি Chrome-এ বসায়।

export type StoredCookie = {
  name: string;
  value: string;
  domain: string; // শুরুর "." ছাড়া
  hostOnly: boolean; // true = শুধু ঠিক ওই host (subdomain নয়)
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite?: "Strict" | "Lax" | "None";
  expires?: number; // Unix seconds; না থাকলে session cookie
};

export type CookieParseResult = { cookies: StoredCookie[]; errors: string[]; format: string };

export const MAX_COOKIES = 3000;
const MAX_VALUE = 4096;
const DOMAIN_RE = /^(?:[a-z0-9-]+\.)*[a-z0-9-]+$/i;
const NAME_RE = /^[^\s;,=]{1,256}$/;

const sameSiteOf = (v: unknown): StoredCookie["sameSite"] => {
  const s = String(v ?? "").toLowerCase();
  if (s === "strict") return "Strict";
  if (s === "lax") return "Lax";
  if (s === "none" || s === "no_restriction") return "None";
  return undefined; // "unspecified" / নেই
};

const toCookie = (raw: Record<string, unknown>): StoredCookie | string => {
  const name = String(raw.name ?? "");
  const value = String(raw.value ?? "");
  let domain = String(raw.domain ?? raw.host ?? "").trim().toLowerCase();
  if (!name || !NAME_RE.test(name)) return `Invalid cookie name "${name.slice(0, 40)}"`;
  if (value.length > MAX_VALUE) return `Cookie "${name}" is too long`;
  if (/[\r\n]/.test(value)) return `Cookie "${name}" has an invalid value`;

  const dotted = domain.startsWith(".");
  domain = domain.replace(/^\.+/, "");
  if (!domain || !DOMAIN_RE.test(domain)) return `Cookie "${name}" has an invalid domain`;

  const hostOnly = typeof raw.hostOnly === "boolean" ? raw.hostOnly : !dotted;
  const path = typeof raw.path === "string" && raw.path.startsWith("/") ? raw.path.slice(0, 1024) : "/";
  const secure = raw.secure === true;
  const httpOnly = raw.httpOnly === true;
  let sameSite = sameSiteOf(raw.sameSite);
  // SameSite=None শুধু secure cookie-তে চলে
  if (sameSite === "None" && !secure) sameSite = undefined;

  const expRaw = raw.expirationDate ?? raw.expires ?? raw.expiry;
  const exp = typeof expRaw === "number" ? expRaw : typeof expRaw === "string" && expRaw.trim() ? Number(expRaw) : NaN;
  const session = raw.session === true || !Number.isFinite(exp) || exp <= 0;
  // কিছু tool millisecond দেয়
  const expires = session ? undefined : Math.floor(exp > 1e11 ? exp / 1000 : exp);

  return { name, value, domain, hostOnly, path, secure, httpOnly, ...(sameSite ? { sameSite } : {}), ...(expires ? { expires } : {}) };
};

const fromNetscape = (text: string) => {
  const items: (StoredCookie | string)[] = [];
  text.split(/\r?\n/).forEach((line, idx) => {
    let l = line.trim();
    let httpOnly = false;
    if (l.startsWith("#HttpOnly_")) {
      httpOnly = true;
      l = l.slice("#HttpOnly_".length);
    } else if (!l || l.startsWith("#")) return;
    const cols = l.split("\t");
    if (cols.length < 7) {
      items.push(`Line ${idx + 1}: expected 7 tab-separated columns`);
      return;
    }
    const [domain, includeSub, path, secure, expiry, name, ...rest] = cols;
    items.push(
      toCookie({
        domain: includeSub.toUpperCase() === "TRUE" && !domain.startsWith(".") ? `.${domain}` : domain,
        hostOnly: includeSub.toUpperCase() !== "TRUE",
        path,
        secure: secure.toUpperCase() === "TRUE",
        expires: Number(expiry),
        name,
        value: rest.join("\t"),
        httpOnly,
      }),
    );
  });
  return items;
};

/** JSON written as base64 (some tools share cookies this way) → the JSON text, or null if it isn't that */
const fromBase64Json = (text: string) => {
  const compact = text.replace(/\s+/g, "");
  if (compact.length < 8 || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(compact)) return null;
  const decoded = Buffer.from(compact.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8").trim();
  return decoded.startsWith("[") || decoded.startsWith("{") ? decoded : null;
};

export const parseCookies = (input: string): CookieParseResult => {
  let text = input.trim();
  if (!text) return { cookies: [], errors: [], format: "empty" };

  let items: (StoredCookie | string)[];
  let format: string;
  const fromBase64 = fromBase64Json(text);
  if (fromBase64) text = fromBase64;

  if (text.startsWith("[") || text.startsWith("{")) {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return { cookies: [], errors: ["This looks like JSON but it could not be read. Check that it was copied completely."], format: "json" };
    }
    const list = Array.isArray(data) ? data : (data as { cookies?: unknown })?.cookies;
    if (!Array.isArray(list)) {
      return { cookies: [], errors: ["Expected a list of cookies."], format: "json" };
    }
    format = fromBase64 ? "base64-json" : "json";
    items = list.map((c) =>
      c && typeof c === "object" ? toCookie(c as Record<string, unknown>) : "Each cookie must be an object",
    );
  } else if (text.includes("\t")) {
    format = "netscape";
    items = fromNetscape(text);
  } else {
    return {
      cookies: [],
      errors: ['Paste cookies exported as JSON (plain or base64) or a Netscape "cookies.txt" file. A plain "name=value" list has no website, so it can\'t be used.'],
      format: "unknown",
    };
  }

  // একই name+domain+path হলে শেষেরটা থাকে
  const map = new Map<string, StoredCookie>();
  const errors: string[] = [];
  for (const item of items) {
    if (typeof item === "string") errors.push(item);
    else map.set(`${item.name}\u0000${item.domain}\u0000${item.path}\u0000${item.hostOnly}`, item);
  }
  const cookies = [...map.values()];
  if (cookies.length > MAX_COOKIES) {
    return { cookies: [], errors: [`Up to ${MAX_COOKIES} cookies per profile.`], format };
  }
  return { cookies, errors: errors.slice(0, 50), format };
};

/** সাইট অনুযায়ী গণনা — UI-তে দেখানোর জন্য (মান ছাড়া) */
export const cookieSummary = (cookies: StoredCookie[]) => {
  const byDomain = new Map<string, number>();
  for (const c of cookies) {
    const site = c.domain.split(".").slice(-2).join(".");
    byDomain.set(site, (byDomain.get(site) ?? 0) + 1);
  }
  return {
    count: cookies.length,
    sites: [...byDomain.entries()].sort((a, b) => b[1] - a[1]).map(([site, count]) => ({ site, count })),
  };
};
