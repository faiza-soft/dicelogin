// Cookie Robot — visits a list of sites in an open DiceCore profile the way a person browsing would:
// opens a page, scrolls and waits, follows a link or two, goes on to the next site. The cookies the sites
// set stay in the profile. It fills in nothing, clicks no buttons and keeps away from links that change
// something (sign out, delete, cart…), since the profile may be signed in.
import type { CdpPipe } from "./cdpPipe";

export type CookieRobotOptions = {
  sites: string[];
  pagesPerSite: number;
  minSeconds: number;
  maxSeconds: number;
  isCancelled: () => boolean;
};
export type CookieRobotResult = { ok: boolean; visited: number; failed: number; cookiesBefore: number; cookiesAfter: number; log: string; error: string | null };

class Cancelled extends Error {}

const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const LOAD_MS = 45_000;
const FILE_RE = /\.(zip|exe|msi|dmg|pkg|apk|pdf|docx?|xlsx?|pptx?|csv|mp[34]|mov|avi|rar|7z|gz|iso|jpe?g|png|gif|svg|webp)$/i;
const ACTION_RE = /log-?out|log-?off|sign-?out|sign-?off|delete|remove|unsubscribe|cancel|cart|basket|checkout|purchase|\bbuy\b|\badd\b|\bpay|download/i;

const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(Math.max(n, min), max) : fallback;
};

/** What the app window sends → safe values (web addresses only) */
export const readRobotOptions = (raw: Record<string, unknown>): Omit<CookieRobotOptions, "isCancelled"> => {
  const sites = (Array.isArray(raw.sites) ? raw.sites : [])
    .filter((s): s is string => typeof s === "string" && s.length <= 500 && URL.canParse(s) && /^https?:$/.test(new URL(s).protocol))
    .slice(0, 100);
  const minSeconds = clamp(raw.minSeconds, 3, 120, 8);
  return { sites: [...new Set(sites)], pagesPerSite: clamp(raw.pagesPerSite, 1, 5, 2), minSeconds, maxSeconds: Math.max(minSeconds, clamp(raw.maxSeconds, 3, 120, 20)) };
};

/** Links worth following: same site, another page, nothing that downloads or changes something */
export const safeLinks = (hrefs: string[], pageUrl: string): string[] => {
  const here = new URL(pageUrl);
  const site = here.hostname.replace(/^www\./, "");
  const out = new Set<string>();
  for (const href of hrefs) {
    if (!URL.canParse(href)) continue;
    const u = new URL(href);
    if (!/^https?:$/.test(u.protocol) || u.hostname.replace(/^www\./, "") !== site) continue;
    if (u.pathname === here.pathname || FILE_RE.test(u.pathname) || ACTION_RE.test(u.pathname + u.search)) continue;
    u.hash = "";
    out.add(u.href);
  }
  return [...out];
};

const countCookies = async (cdp: CdpPipe) => {
  const r = await cdp.send<{ cookies: unknown[] }>("Storage.getCookies", {}, 30_000).catch(() => null);
  return r?.cookies.length ?? 0;
};

export const runCookieRobot = async (cdp: CdpPipe, opts: CookieRobotOptions): Promise<CookieRobotResult> => {
  const lines: string[] = [];
  const log = (msg: string) => lines.push(`${new Date().toISOString().slice(11, 19)} ${msg}`);
  const cookiesBefore = await countCookies(cdp);
  let visited = 0;
  let failed = 0;
  let error: string | null = null;

  const { targetId } = await cdp.send<{ targetId: string }>("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
  const send = <T = unknown>(method: string, params: Record<string, unknown> = {}, timeoutMs = 30_000) => cdp.send<T>(method, params, timeoutMs, sessionId);
  // an "are you sure?" or alert box would hold the page up
  const off = cdp.onEvent((e) => {
    if (e.method === "Page.javascriptDialogOpening" && e.sessionId === sessionId) void send("Page.handleJavaScriptDialog", { accept: e.params.type === "beforeunload" }).catch(() => undefined);
  });

  const pause = async (ms: number) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (opts.isCancelled()) throw new Cancelled("Cancelled");
      await sleep(Math.min(400, Math.max(0, end - Date.now())));
    }
    if (opts.isCancelled()) throw new Cancelled("Cancelled");
  };
  const evaluate = async <T>(expression: string) => (await send<{ result?: { value?: T } }>("Runtime.evaluate", { expression, returnByValue: true }, 10_000)).result?.value;

  const open = async (url: string) => {
    const r = await send<{ errorText?: string }>("Page.navigate", { url }, LOAD_MS);
    if (r.errorText) throw new Error(r.errorText);
    const end = Date.now() + LOAD_MS;
    await pause(300);
    while (Date.now() < end) {
      if ((await evaluate<string>("document.readyState").catch(() => null)) === "complete") return;
      await pause(400);
    }
  };

  /** Read for a while: scroll down in small steps, sometimes back up */
  const browse = async () => {
    const end = Date.now() + rand(opts.minSeconds, opts.maxSeconds) * 1000;
    const vp = (await evaluate<{ w: number; h: number }>("({ w: innerWidth, h: innerHeight })").catch(() => undefined)) ?? { w: 1000, h: 700 };
    while (Date.now() < end) {
      const deltaY = (Math.random() < 0.15 ? -1 : 1) * rand(80, 260);
      await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: vp.w / 2 + rand(-60, 60), y: vp.h / 2 + rand(-60, 60), deltaX: 0, deltaY }, 10_000).catch(() => undefined);
      await pause(Math.min(rand(400, 2200), Math.max(0, end - Date.now())));
    }
  };

  try {
    await send("Page.enable");
    await send("Page.bringToFront").catch(() => undefined);
    for (const [i, site] of opts.sites.entries()) {
      if (opts.isCancelled()) throw new Cancelled("Cancelled");
      try {
        await open(site);
        await browse();
        let pages = 1;
        while (pages < opts.pagesPerSite) {
          const at = (await evaluate<string>("location.href")) ?? site;
          const hrefs = (await evaluate<string[]>("[...document.querySelectorAll('a[href]')].slice(0, 600).map((a) => a.href)")) ?? [];
          const links = /^https?:/.test(at) ? safeLinks(hrefs, at) : [];
          if (!links.length) break;
          await open(links[rand(0, links.length - 1)]);
          await browse();
          pages++;
        }
        visited++;
        log(`${i + 1}/${opts.sites.length} ${site} — ${pages} page${pages === 1 ? "" : "s"}`);
      } catch (err) {
        if (err instanceof Cancelled || cdp.isClosed) throw err;
        // one site that's down doesn't stop the rest
        failed++;
        log(`${i + 1}/${opts.sites.length} ${site} — couldn't open: ${(err as Error).message}`);
      }
    }
    if (!visited) error = "None of the sites could be opened.";
  } catch (err) {
    error = err instanceof Cancelled ? "Cancelled" : cdp.isClosed ? "The browser was closed." : (err as Error).message;
    log(error);
  } finally {
    off();
    await cdp.send("Target.closeTarget", { targetId }).catch(() => undefined);
  }
  const cookiesAfter = cdp.isClosed ? cookiesBefore : await countCookies(cdp);
  log(`cookies: ${cookiesBefore} before, ${cookiesAfter} now`);
  return { ok: !error, visited, failed, cookiesBefore, cookiesAfter, log: lines.join("\n"), error };
};
