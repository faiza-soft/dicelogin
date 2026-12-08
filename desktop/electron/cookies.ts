// Imported cookie → Chrome (CDP Storage.setCookies)।
// একবারই বসানো হয় (import বদলালে আবার) — নইলে প্রতিবার খোলার সময় পুরনো cookie
// browser-এর নতুন login-কে মুছে দিত।
import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { CdpPipe } from "./cdpPipe";

export type StoredCookie = {
  name: string;
  value: string;
  domain: string;
  hostOnly: boolean;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite?: "Strict" | "Lax" | "None";
  expires?: number;
};

const MAX_COOKIES = 3000;
const DOMAIN_RE = /^(?:[a-z0-9-]+\.)*[a-z0-9-]+$/i;

/** Renderer থেকে আসা JSON যাচাই — ভুল কিছু থাকলে সেটা বাদ */
export const readCookies = (raw: unknown): StoredCookie[] => {
  if (typeof raw !== "string" || !raw.trim()) return [];
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    throw new Error("The saved cookies could not be read. Import them again.");
  }
  if (!Array.isArray(list)) throw new Error("The saved cookies could not be read. Import them again.");
  return list
    .slice(0, MAX_COOKIES)
    .filter(
      (c): c is StoredCookie =>
        !!c &&
        typeof c.name === "string" &&
        typeof c.value === "string" &&
        typeof c.domain === "string" &&
        DOMAIN_RE.test(c.domain) &&
        typeof c.path === "string" &&
        c.path.startsWith("/") &&
        !/[\r\n]/.test(c.value),
    );
};

export const toCdp = (c: StoredCookie) => ({
  name: c.name,
  value: c.value,
  // host-only cookie: domain না দিয়ে url — নইলে Chrome subdomain-এও পাঠায়
  ...(c.hostOnly ? { url: `${c.secure ? "https" : "http"}://${c.domain}${c.path}` } : { domain: `.${c.domain}` }),
  path: c.path,
  secure: !!c.secure,
  httpOnly: !!c.httpOnly,
  ...(c.sameSite ? { sameSite: c.sameSite } : {}),
  ...(typeof c.expires === "number" && c.expires > 0 ? { expires: c.expires } : {}),
});

/** Chrome (CDP Network.Cookie) → our normalized shape */
export const fromCdp = (c: {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires?: number;
  secure?: boolean;
  httpOnly?: boolean;
  sameSite?: string;
  session?: boolean;
}): StoredCookie => ({
  name: c.name,
  value: c.value,
  domain: c.domain.startsWith(".") ? c.domain.slice(1) : c.domain,
  hostOnly: !c.domain.startsWith("."),
  path: c.path || "/",
  secure: !!c.secure,
  httpOnly: !!c.httpOnly,
  ...(c.sameSite === "Strict" || c.sameSite === "Lax" || c.sameSite === "None" ? { sameSite: c.sameSite } : {}),
  ...(!c.session && typeof c.expires === "number" && c.expires > 0 ? { expires: Math.round(c.expires) } : {}),
});

const markerFile = (profileDir: string) => path.join(profileDir, ".dicelogin-cookies");
const hashOf = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");

/** এই import আগে বসানো হয়নি? */
export const cookiesPending = (profileDir: string, raw: unknown) => {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    return fs.readFileSync(markerFile(profileDir), "utf8").trim() !== hashOf(raw);
  } catch {
    return true;
  }
};

/** A browser that was just downloaded can be slow to answer on its first start (the antivirus scans it) */
export const COOKIE_WAIT_MS = 60_000;

/**
 * Storage.setCookies, asked once more when Chrome didn't answer: a request is lost when Chrome's network
 * service restarts (it can on a first start), and the restarted service answers the second one
 */
export const setCookiesRetrying = async (cdp: CdpPipe, cookies: ReturnType<typeof toCdp>[]) => {
  for (let attempt = 1; ; attempt++) {
    try {
      await cdp.send("Storage.setCookies", { cookies }, COOKIE_WAIT_MS / 2);
      return;
    } catch (err) {
      if (attempt >= 2 || !/did not answer/.test((err as Error).message)) throw err;
    }
  }
};

/** Cookie বসানো; সফল হলে marker লেখা — পরের বার আর বসানো হয় না */
export const applyCookies = async (cdp: CdpPipe, profileDir: string, raw: string) => {
  const cookies = readCookies(raw);
  if (cookies.length) {
    // বড় list ভাগে ভাগে
    for (let i = 0; i < cookies.length; i += 500) {
      await setCookiesRetrying(cdp, cookies.slice(i, i + 500).map(toCdp));
    }
  }
  fs.writeFileSync(markerFile(profileDir), hashOf(raw), "utf8");
  return cookies.length;
};
