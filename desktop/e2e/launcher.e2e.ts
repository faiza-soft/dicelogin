// E2E — আসল Chrome (DiceCore) ও Firefox (DiceFox) launcher দিয়ে খোলা; backend / database লাগে না।
// একটা password-দেওয়া test proxy নিজেই উত্তর দেয় আর browser যা পাঠায় তা রেখে দেয়:
// proxy দিয়ে গেল কি না, User-Agent, ভাষা, imported cookie। তারপর automation (DevTools) ও বন্ধ করা।
//   npm run test:e2e        (Chrome / Firefox install না থাকলে সেই অংশ skip)
import crypto from "crypto";
import { app } from "electron";
import fs from "fs";
import os from "os";
import path from "path";
import * as ProxyChainNs from "proxy-chain";

const ProxyChain = ((ProxyChainNs as unknown as { default?: typeof ProxyChainNs }).default ?? ProxyChainNs) as typeof ProxyChainNs;

const userData = fs.mkdtempSync(path.join(os.tmpdir(), "dicelogin-e2e-"));
app.setPath("userData", userData);
app.on("window-all-closed", () => undefined); // window নেই — app যেন নিজে বন্ধ না হয়

// Proxy location without the internet: the launcher uses this instead of asking an IP-location service
// the checks below use the Chrome / Firefox installed on the machine; the "own engines" part turns this off
process.env.DICELOGIN_SYSTEM_BROWSERS = "1";
process.env.DICELOGIN_TEST_GEO = JSON.stringify({ ip: "203.0.113.7", countryCode: "JP", timezone: "Asia/Tokyo", latitude: 35.68, longitude: 139.69, country: "Japan", region: "Tokyo", city: "Chiyoda", postal: "100-0001" });

// ─── ছোট assertion helper ────────────────────────────────────
let failed = 0;
// on a failure: how the tabs since the last check arrived (geo.ts), to tell a timing problem from a bug
process.env.DICELOGIN_CDP_TRACE = "1";
process.env.DICELOGIN_CHROME_LOG = "1";
let traceMark = 0;
// the trace array itself (geo.ts is loaded once the app is ready), so each check reads it right away, in order
let trace: string[] | null = null;
void app.whenReady().then(async () => {
  trace = (await import("../electron/geo")).cdpTrace;
});
/** every check in order, for the run's public summary (GitHub Actions job summary) */
const results: { label: string; ok: boolean }[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => {
  if (!ok) failed++;
  results.push({ label, ok });
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${!ok && detail !== undefined ? ` — got ${JSON.stringify(detail)}` : ""}`);
  if (!trace) return;
  if (!ok) for (const line of trace.slice(Math.max(traceMark, trace.length - 250))) console.log(`      · ${line}`);
  traceMark = trace.length;
};

/** The checks as Markdown in the job summary: the public record of each (weekly) real-browser test */
const writeSummary = () => {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  const system = { win32: "Windows", darwin: "macOS", linux: "Linux" }[process.platform as string] ?? process.platform;
  const lines = [
    `### Real-browser checks — ${system}, ${new Date().toISOString().slice(0, 10)}`,
    "",
    `${results.filter((r) => r.ok).length} of ${results.length} passed${process.env.DICELOGIN_E2E_FIREFOX ? ` · DiceFox: ${process.env.DICELOGIN_E2E_FIREFOX}` : ""}`,
    "",
    "<details><summary>Every check</summary>",
    "",
    ...results.map((r) => `- ${r.ok ? "✅" : "❌"} ${r.label.replace(/[\r\n<>]/g, " ")}`),
    "",
    "</details>",
    "",
  ];
  try {
    fs.appendFileSync(file, lines.join("\n"));
  } catch {
    /* the summary is a bonus */
  }
};

/** the end of each Chrome log written in the last few minutes (Chrome's own words when it stops answering) */
const chromeLogs = async () => {
  const { profilesRoot } = await import("../electron/appSettings");
  for (const id of fs.existsSync(profilesRoot()) ? fs.readdirSync(profilesRoot()) : []) {
    const file = path.join(profilesRoot(), id, "chrome-stderr.log");
    if (!fs.existsSync(file) || Date.now() - fs.statSync(file).mtimeMs > 5 * 60_000) continue;
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean);
    console.log(`      Chrome log of ${id} (last ${Math.min(40, lines.length)} of ${lines.length} lines):`);
    for (const line of lines.slice(-40)) console.log(`      | ${line.slice(0, 300)}`);
  }
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (cond: () => boolean, ms: number) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (cond()) return true;
    await wait(250);
  }
  return cond();
};

// ─── test proxy ──────────────────────────────────────────────
type Seen = { host: string; auth: string; url: string; ua?: string; lang?: string; cookie?: string };
const seen: Seen[] = [];
const PROXY_USER = "e2e-user";
const PROXY_PASS = "e2e:p@ss"; // ":" ও "@" — encode ঠিক হয় কি না
const SITE = "dicelogin.test";
/** long enough to scroll, with one link worth following and two that aren't */
const ROBOT_PAGE = `<!doctype html><title>robot</title><a href="/robot/more">More</a><a href="/logout">Sign out</a><a href="/robot/setup.exe">Get it</a><div style="height:4000px"></div>`;

// a page that puts its own Function.prototype.toString in place at once, like Angular's zone.js
const PATCHED_PAGE = `<!doctype html><script>(() => { const t = Function.prototype.toString; Function.prototype.toString = function toString() { return t.apply(this, arguments); }; })()</script><title>patched</title><p>ok</p>`;

// a page for the automation flow checks
const FORM_PAGE =
  "<!doctype html><title>form</title><input id=\"q\" name=\"q\"><button id=\"go\" onclick=\"document.getElementById('out').textContent='hi '+document.getElementById('q').value\">Go</button><p id=\"out\"></p><div class=\"total\">42.00</div>";

/** The same form for DiceFox: the answer also goes in the title, which the window tools can read */
const FX_FORM_PAGE =
  "<!doctype html><title>fxform</title><input id=\"q\" style=\"width:300px\" oninput=\"document.title='hi '+this.value\">";

const startProxy = async () => {
  const server = new ProxyChain.Server({
    port: 0,
    host: "127.0.0.1",
    prepareRequestFunction: ({ request, username, password, hostname }) => {
      const auth = `${username}:${password}`;
      if (hostname === SITE) {
        seen.push({
          host: hostname,
          auth,
          url: request.url ?? "",
          ua: request.headers["user-agent"],
          lang: request.headers["accept-language"] as string | undefined,
          cookie: request.headers.cookie,
        });
      }
      if (username !== PROXY_USER || password !== PROXY_PASS) return { requestAuthentication: true };
      // এই site-এর উত্তর proxy নিজেই দেয়; বাকি সব আটকানো (browser-এর background request বাইরে যায় না)
      return {
        customResponseFunction: () => ({
          statusCode: hostname === SITE ? 200 : 403,
          headers: { "content-type": "text/html", ...(request.url?.includes("/robot") ? { "set-cookie": "robot=1; Max-Age=86400; Path=/" } : {}) },
          body: request.url?.includes("/patched") ? PATCHED_PAGE : request.url?.includes("/fxform") ? FX_FORM_PAGE : request.url?.includes("/form") ? FORM_PAGE : request.url?.includes("/robot") ? ROBOT_PAGE : "<!doctype html><title>e2e</title><p>ok</p>",
        }),
      };
    },
  });
  await server.listen();
  return server;
};

const profile = (id: string, engine: "chromium" | "firefox", ua: string, proxyPort: number) => ({
  id,
  number: 7,
  name: id,
  remark: "",
  browserType: engine,
  browserVersion: engine === "firefox" ? 160 : 146,
  os: "windows",
  osVersion: "11",
  userAgent: ua,
  proxy: { type: "http", host: "127.0.0.1", port: proxyPort, username: PROXY_USER, password: PROXY_PASS },
  // the start page shows the username and a live 2FA code (RFC 6238 test key)
  platforms: [{ platformKey: "facebook", username: "e2e@example.com", twoFAKey: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" }],
  group: { name: "E2E group" },
  tags: ["e2e"],
  tabs: [{ url: `http://${SITE}/check`, order: 1 }],
  fingerprint: {
    webrtc: "protect",
    language: "custom",
    customLanguage: "de-DE",
    timezone: "proxy",
    location: "proxy",
    screenResolution: "custom",
    customResolutionValue: "1600x900@1.25",
    cpuMode: "custom",
    cpuCore: "6",
    doNotTrack: "on",
  },
  cookie: JSON.stringify([
    { name: "imported", value: "from-dicelogin", domain: SITE, hostOnly: true, path: "/", secure: false, httpOnly: false, expires: 1893456000 },
  ]),
  extensions: [],
});

const cdp = (ws: string, method: string) =>
  new Promise<Record<string, unknown>>((resolve, reject) => {
    const sock = new WebSocket(ws);
    const timer = setTimeout(() => reject(new Error("CDP timeout")), 10000);
    sock.onopen = () => sock.send(JSON.stringify({ id: 1, method }));
    sock.onmessage = (m) => {
      const msg = JSON.parse(String(m.data));
      if (msg.id === 1) {
        clearTimeout(timer);
        sock.close();
        resolve(msg.result ?? {});
      }
    };
    sock.onerror = () => reject(new Error("CDP connection failed"));
  });

/** Close the first page whose URL contains `urlPart` */
const closeTab = (ws: string, urlPart: string) =>
  new Promise<void>((resolve, reject) => {
    const sock = new WebSocket(ws);
    const timer = setTimeout(() => reject(new Error("CDP timeout")), 30000);
    sock.onopen = () => sock.send(JSON.stringify({ id: 1, method: "Target.getTargets" }));
    sock.onmessage = (m) => {
      const msg = JSON.parse(String(m.data));
      if (msg.id === 1) {
        const t = (msg.result?.targetInfos ?? []).find((x: { type: string; url: string }) => x.type === "page" && x.url.includes(urlPart));
        if (!t) {
          clearTimeout(timer);
          sock.close();
          return reject(new Error(`no tab with ${urlPart}`));
        }
        sock.send(JSON.stringify({ id: 2, method: "Target.closeTarget", params: { targetId: t.targetId } }));
      } else if (msg.id === 2) {
        clearTimeout(timer);
        sock.close();
        resolve();
      }
    };
    sock.onerror = () => reject(new Error("CDP connection failed"));
  });

/** Evaluate JS in the first page whose URL contains `urlPart`, or in a new tab opened at `openUrl` */
const cdpEval = (ws: string, expression: string, opts: { urlPart?: string; openUrl?: string }) =>
  new Promise<unknown>((resolve, reject) => {
    const sock = new WebSocket(ws);
    let id = 0;
    const pending = new Map<number, (r: Record<string, unknown>) => void>();
    const call = (method: string, params: Record<string, unknown> = {}, sessionId?: string) =>
      new Promise<Record<string, unknown>>((res) => {
        const i = ++id;
        pending.set(i, res);
        sock.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params }));
      });
    const timer = setTimeout(() => reject(new Error("CDP timeout")), 30000);
    sock.onmessage = (m) => {
      const msg = JSON.parse(String(m.data));
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)!(msg.result ?? msg);
        pending.delete(msg.id);
      }
    };
    sock.onerror = () => reject(new Error("CDP connection failed"));
    sock.onopen = async () => {
      try {
        let targetId: string | undefined;
        if (opts.openUrl) {
          targetId = (await call("Target.createTarget", { url: opts.openUrl })).targetId as string;
        } else {
          const { targetInfos } = (await call("Target.getTargets")) as { targetInfos: { targetId: string; type: string; url: string }[] };
          targetId = targetInfos.find((t) => t.type === "page" && t.url.includes(opts.urlPart ?? ""))?.targetId;
        }
        if (!targetId) throw new Error("page not found");
        const { sessionId } = (await call("Target.attachToTarget", { targetId, flatten: true })) as { sessionId: string };
        const { cdpTrace } = await import("../electron/geo");
        cdpTrace.push(`test: ${opts.openUrl ? `opened ${opts.openUrl.slice(-30)} as` : "reads"} page ${targetId.slice(0, 6)}`);
        if (opts.openUrl) {
          // a new tab waits until DiceLogin has set it up (slow on CI); until then it shows its first,
          // empty page — measuring that would test about:blank, not the page
          // …and until DiceLogin has set it up and let it run: a DevTools client can read a paused tab, and
          // measuring before that would test the race, not the values
          const { setUpTargets } = await import("../electron/geo");
          for (let i = 0; i < 120 && !setUpTargets.has(targetId); i++) await wait(250);
          const want = opts.openUrl.split("/").pop()!;
          for (let i = 0; i < 40; i++) {
            const at = (await call("Runtime.evaluate", { expression: "location.href + ' ' + document.readyState", returnByValue: true }, sessionId)) as { result?: { value?: string } };
            const v = at.result?.value ?? "";
            if (v.includes(want) && v.endsWith(" complete")) break;
            await wait(250);
          }
        }
        const info = (await call("Target.getTargetInfo", { targetId })) as { targetInfo?: { url?: string } };
        cdpTrace.push(`test: measuring ${targetId.slice(0, 6)} at ${String(info.targetInfo?.url ?? "?").slice(-40)}`);
        const r = (await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId)) as { result?: { value?: unknown } };
        resolve(r.result?.value);
      } catch (err) {
        reject(err);
      } finally {
        clearTimeout(timer);
        sock.close();
      }
    };
  });

/** The browser shows the profile's own icon: the engine's logo with its number (#7) */
const checkProfileIcon = async (engine: "chromium" | "firefox", id: string) => {
  const png = path.join(userData, "profile-icons", `${engine === "firefox" ? "dicefox" : "dicecore"}-7-v1.png`);
  const made = fs.existsSync(png) ? fs.statSync(png).size : 0;
  check("the profile's icon (logo with #7) is made", made > 2000, made);
  if (process.platform === "win32") {
    const launcher = await import("../electron/launcher");
    const { taskbarIds } = await import("../electron/taskbarWin");
    const pid = launcher.runningPids().find((r) => r.id === id)?.pid;
    const want = `DiceLogin.Profile.${id}`;
    let ids: string[] = [];
    const by = Date.now() + 20000;
    while (Date.now() < by) {
      ids = pid ? await taskbarIds(pid) : [];
      if (ids.length && ids.every((x) => x === want)) break;
      await wait(500);
    }
    check("its windows have the profile's own taskbar button and icon", ids.length > 0 && ids.every((x) => x === want), ids);
  }
  if (process.platform === "darwin" && engine === "chromium") {
    const { dockTileResults } = await import("../electron/profileIcon");
    check("its Dock tile is the profile's icon", dockTileResults.get(id) === "ok", dockTileResults.get(id));
  }
  if (process.platform === "linux") {
    const { desktopEntryPath, windowClassOf } = await import("../electron/profileIcon");
    const f = desktopEntryPath(windowClassOf(id));
    const text = fs.existsSync(f) ? fs.readFileSync(f, "utf-8") : "";
    check("a .desktop entry gives its windows the icon", text.includes(`StartupWMClass=${windowClassOf(id)}`) && text.includes(`Icon=${png}`), text);
  }
};

/**
 * What a page, a Worker and a new iframe each say about the browser: antidetect browsers are often caught by a
 * worker or a fresh iframe that shows the real values while the page shows the profile's
 */
const CONSISTENCY_EXPR = `new Promise((resolve) => {
  const read = "({ ua: navigator.userAgent, platform: navigator.platform, langs: navigator.languages.join(','), cores: navigator.hardwareConcurrency, mem: navigator.deviceMemory, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, off: new Date('2026-01-15T00:00:00Z').getTimezoneOffset(), webdriver: navigator.webdriver })";
  const main = eval(read);
  const f = document.createElement('iframe');
  document.body.appendChild(f);
  const frame = f.contentWindow.eval(read);
  const screens = { main: [screen.width, screen.height], frame: [f.contentWindow.screen.width, f.contentWindow.screen.height] };
  const done = (worker) => resolve(JSON.stringify({ main, frame, worker, screens }));
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['postMessage(' + read + ')'], { type: 'text/javascript' })));
    w.onmessage = (e) => done(e.data);
    w.onerror = () => done('error');
  } catch (e) { done('error: ' + e.message); }
  setTimeout(() => done('timeout'), 5000);
})`;

/** The differences between the page and its worker / iframe ("" when they agree) */
const inconsistencies = (raw: unknown) => {
  type Values = Record<string, unknown>;
  const r = JSON.parse(String(raw)) as { main: Values; frame: Values; worker: Values | string; screens: { main: number[]; frame: number[] } };
  const out: string[] = [];
  for (const [where, other] of [["iframe", r.frame], ["worker", r.worker]] as const) {
    if (typeof other !== "object") {
      out.push(`${where}: ${other}`);
      continue;
    }
    // workers have no navigator.webdriver
    for (const k of Object.keys(r.main)) if (!(where === "worker" && k === "webdriver") && JSON.stringify(r.main[k]) !== JSON.stringify(other[k])) out.push(`${where}.${k}: ${JSON.stringify(other[k])} ≠ ${JSON.stringify(r.main[k])}`);
  }
  if (r.screens.main.join("x") !== r.screens.frame.join("x")) out.push(`iframe screen ${r.screens.frame.join("x")} ≠ ${r.screens.main.join("x")}`);
  return { text: out.join("; "), main: r.main };
};

const TZ_EXPR = "Intl.DateTimeFormat().resolvedOptions().timeZone + ' ' + new Date('2026-01-15T00:00:00Z').getTimezoneOffset()";

app.whenReady().then(async () => {
  const launcher = await import("../electron/launcher");
  const { findChrome, findFirefox } = await import("../electron/appSettings");
  const proxy = await startProxy();
  const proxyPort = (proxy.server.address() as { port: number }).port;

  // DICELOGIN_E2E_FIREFOX=download: the Firefox tests run on the official build DiceLogin downloads (what
  // customers get as DiceFox) instead of the one installed on the computer
  if (process.env.DICELOGIN_E2E_FIREFOX === "download") {
    const engines = await import("../electron/engines");
    engines.setEnginesDir(path.join(userData, "engines firefox-tests"));
    const stable = (await engines.listAvailable("firefox")).find((a) => a.stable)!;
    const got = await engines.installEngine(stable.major, () => {}, "firefox");
    process.env.FIREFOX_PATH = got.exe;
  }
  // DICELOGIN_E2E_FIREFOX=stealth: on DiceFox's stealth engine (what profiles on Auto open in)
  if (process.env.DICELOGIN_E2E_FIREFOX === "stealth") {
    const engines = await import("../electron/engines");
    engines.setEnginesDir(path.join(userData, "engines firefox-tests"));
    process.env.FIREFOX_PATH = (await engines.installStealth()).exe;
  }
  {
    const { firefoxVersionOf } = await import("../electron/fingerprint");
    const fx = findFirefox();
    console.log(`Firefox for the tests: ${fx ? `${fx} (${firefoxVersionOf(fx)})` : "none"}`);
  }

  const runOne = async (engine: "chromium" | "firefox", id: string, ua: string, automation: boolean) => {
    seen.length = 0;
    const p = profile(id, engine, ua, proxyPort);
    const t0 = Date.now();
    const result = await launcher.launchProfile(p, { automation });
    check("opens", launcher.isProfileRunning(id));
    await checkProfileIcon(engine, id);
    const otherWarnings = result.warnings.filter((w) => !w.startsWith("This profile is set up as"));
    check("no extension warnings", otherWarnings.length === 0, otherWarnings);

    // the first start of a just-unpacked browser is slow on Windows (it checks the new files): 35s seen
    const reached = await until(() => seen.some((s) => s.ua), 90000);
    const hit = seen.find((s) => s.ua);
    check("the page went through the proxy", reached, seen);
    check("proxy username / password (with ':' and '@') passed correctly", hit?.auth === `${PROXY_USER}:${PROXY_PASS}`, hit?.auth);
    // the version in the user-agent follows the installed browser
    const { alignChromeUa, alignFirefoxUa, chromeVersionOf, firefoxVersionOf } = await import("../electron/fingerprint");
    const expectedUa = engine === "firefox" ? alignFirefoxUa(ua, firefoxVersionOf(findFirefox()!)) : alignChromeUa(ua, chromeVersionOf(findChrome()!));
    check("user-agent is the profile's (version = installed browser)", hit?.ua === expectedUa, hit?.ua);
    {
      const { profilesRoot } = await import("../electron/appSettings");
      const page = path.join(profilesRoot(), engine === "firefox" ? `${id}-firefox` : id, "start_page.html");
      const html = fs.existsSync(page) ? fs.readFileSync(page, "utf8") : "";
      // the start page shows the user-agent the browser sends, not the one saved with the profile
      check("the start page shows the user-agent that's sent", html.includes(expectedUa.replace(/&/g, "&amp;")), html ? "another one" : "no start page");
    }
    check("language is de-DE", !!hit?.lang?.startsWith("de-DE"), hit?.lang);
    check("imported cookie is sent", !!hit?.cookie?.includes("imported=from-dicelogin"), hit?.cookie);
    console.log(`    (first request after ${Math.round((Date.now() - t0) / 100) / 10}s)`);

    if (automation) {
      const a = result.automation;
      check("automation endpoint on 127.0.0.1", !!a && /^ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\//.test(a.wsEndpoint), a);
      if (a) {
        const v = await cdp(a.wsEndpoint, "Browser.getVersion");
        check("DevTools answers like it does for Puppeteer", /Chrome\//.test(String(v.product ?? "")), v);
        // read the page once it has loaded: the proxy sees the request while the tab is still switching
        // from its first blank page to the site, and a read in between can land on the blank page
        const loadedBy = Date.now() + 10000;
        while (Date.now() < loadedBy) {
          const state = await cdpEval(a.wsEndpoint, "location.href + ' ' + document.readyState", { urlPart: SITE }).catch(() => "");
          if (String(state).endsWith("complete")) break;
          await wait(200);
        }
        const tz = await cdpEval(a.wsEndpoint, TZ_EXPR, { urlPart: SITE });
        check("time zone matches the proxy (Asia/Tokyo)", tz === "Asia/Tokyo -540", tz);
        const tz2 = await cdpEval(a.wsEndpoint, TZ_EXPR, { openUrl: `http://${SITE}/new-tab` });
        check("a tab opened later gets it too", tz2 === "Asia/Tokyo -540", tz2);
        // tabs of one site share a renderer, and Chrome keeps one time zone per renderer: closing the tab
        // that set it first must not give the other tab this computer's time zone back
        await closeTab(a.wsEndpoint, `${SITE}/check`);
        await wait(1000);
        const tz3 = await cdpEval(a.wsEndpoint, TZ_EXPR, { urlPart: "/new-tab" });
        check("closing another tab of the site keeps the time zone", tz3 === "Asia/Tokyo -540", tz3);
        const loc = await cdpEval(a.wsEndpoint, "Intl.DateTimeFormat().resolvedOptions().locale", { urlPart: SITE });
        check("Intl locale follows the profile language (de-DE)", loc === "de-DE", loc);
        // in a tab of its own: when a DevTools client leaves a tab, Chrome gives it this computer's navigator.platform
        // back, and the tab above has been read (and left) several times
        const same = inconsistencies(await cdpEval(a.wsEndpoint, CONSISTENCY_EXPR, { openUrl: `http://${SITE}/same-values` }));
        await closeTab(a.wsEndpoint, `${SITE}/same-values`);
        check("a Worker and a new iframe say the same as the page (user-agent, platform, languages, CPU, memory, time zone)", same.text === "", same.text);
        check("… and they say the profile's values", same.main.platform === "Win32" && same.main.cores === 6 && same.main.tz === "Asia/Tokyo" && String(same.main.langs).startsWith("de-DE"), same.main);
        const ident = (await cdpEval(
          a.wsEndpoint,
          "navigator.userAgentData.getHighEntropyValues(['platformVersion','fullVersionList']).then(h => JSON.stringify({ platform: navigator.platform, ch: navigator.userAgentData.platform, chv: h.platformVersion, brands: navigator.userAgentData.brands.map(b => b.brand), w: screen.width, h: screen.height, dpr: devicePixelRatio, cores: navigator.hardwareConcurrency, dnt: navigator.doNotTrack, ua: navigator.userAgent, webdriver: navigator.webdriver }))",
          // Client Hints exist only on secure pages — the file:// start page is one
          { urlPart: "start_page.html" },
        )) as string;
        const id = JSON.parse(ident) as Record<string, unknown>;
        check("navigator.platform and Client Hints say Windows 11", id.platform === "Win32" && id.ch === "Windows" && id.chv === "19.0.0", id);
        const page = String(
          await cdpEval(
            a.wsEndpoint,
            "new Promise((r) => setTimeout(() => r(JSON.stringify({ ip: document.getElementById('ip').textContent, place: document.getElementById('place').textContent, title: document.title, group: document.body.innerText.includes('E2E group'), user: document.body.innerText.includes('e2e@example.com'), code: (document.querySelector('.totp .code') || {}).textContent || '' })), 1500))",
            { urlPart: "start_page.html" },
          ),
        );
        const sp = JSON.parse(page) as { ip: string; place: string; title: string; group: boolean; user: boolean; code: string };
        check("the start page shows the proxy's IP and place", sp.ip === "203.0.113.7" && sp.place === "Chiyoda, Tokyo, Japan", sp);
        check("… the profile's number, group and account", sp.title.startsWith("#7 · ") && sp.group && sp.user, sp);
        check("… and a live 2FA code", /^\d{3} \d{3}$/.test(sp.code), sp.code);
        check("Client Hints keep the browser's real brands", Array.isArray(id.brands) && (id.brands as string[]).includes("Google Chrome"), id.brands);
        check("screen 1600x900 at 1.25x", id.w === 1600 && id.h === 900 && id.dpr === 1.25, { w: id.w, h: id.h, dpr: id.dpr });
        check("6 CPU cores", id.cores === 6, id.cores);
        check("Do Not Track on", id.dnt === "1", id.dnt);
        check("page user-agent matches the header", id.ua === expectedUa, id.ua);
        // sites look for this to spot automated browsers — a profile opened from DiceLogin must not show it
        check("navigator.webdriver is false", id.webdriver === false, id.webdriver);
        // "protect": WebRTC finds no address at all. With the setting ignored (Chrome renamed its switch once) it finds some
        const rtc = await cdpEval(
          a.wsEndpoint,
          "(async () => { const c = new RTCPeerConnection(); c.createDataChannel('x'); let n = 0; c.onicecandidate = (e) => { if (e.candidate && e.candidate.candidate) n++; }; await c.setLocalDescription(await c.createOffer()); await new Promise((r) => { const t = setTimeout(r, 8000); c.onicegatheringstatechange = () => { if (c.iceGatheringState === 'complete') { clearTimeout(t); r(); } }; }); c.close(); return n; })()",
          { urlPart: SITE },
        );
        check("WebRTC shows no address around the proxy", rtc === 0, rtc);
        // data for the cloud-sync check below
        await cdpEval(a.wsEndpoint, "localStorage.setItem('dl', 'sync-ok'); document.cookie = 'synced=yes; max-age=86400; path=/'; 'ok'", {
          urlPart: SITE,
        });
      }
    }

    const s0 = Date.now();
    await launcher.stopProfile(id);
    const closed = await until(() => !launcher.isProfileRunning(id), 15000);
    if (process.platform === "linux") {
      const { desktopEntryPath, windowClassOf } = await import("../electron/profileIcon");
      check("the profile's .desktop entry goes when it closes", !fs.existsSync(desktopEntryPath(windowClassOf(id))));
    }
    const secs = (Date.now() - s0) / 1000;
    // CI machines are slower (and Windows CI has no interactive desktop for Firefox's close message)
    check(`closes cleanly (${secs.toFixed(1)}s)`, closed && secs < (process.env.CI ? 20 : 7), secs);

    // Clear cache on the closed profile (its cookies are read right after)
    const { getProfileCookies, setProfileCookies } = await import("../electron/profileCookies");
    await wait(1500);
    const { clearCaches } = await import("../electron/storage");
    const { cacheSize } = await import("../electron/profileClean");
    const folder = path.join((await import("../electron/appSettings")).profilesRoot(), engine === "firefox" ? `${id}-firefox` : id);
    if (engine === "firefox") {
      // Firefox closed this soon may not have written any cache yet
      fs.mkdirSync(path.join(folder, "cache2", "entries"), { recursive: true });
      fs.writeFileSync(path.join(folder, "cache2", "entries", "E2E"), "cached page");
    }
    const hadCache = await cacheSize(folder, engine);
    const cleared = await clearCaches([id]);
    check("clearing the cache empties it", hadCache > 0 && cleared.freed === hadCache && cleared.skipped === 0 && (await cacheSize(folder, engine)) === 0, { hadCache, cleared });
    const stored = await getProfileCookies(id, engine);
    check("reads the closed profile's cookies (name, value and site)", stored.some((c) => c.name === "imported" && c.value === "from-dicelogin" && c.domain === SITE), stored.map((c) => `${c.name}@${c.domain}`));
    if (engine === "chromium") {
      const edited = [...stored.filter((c) => c.name !== "imported"), { name: "edited", value: "yes", domain: SITE, hostOnly: true, path: "/", secure: false, httpOnly: false, expires: 1893456000 }];
      await setProfileCookies(id, engine, JSON.stringify(edited));
      const after = await getProfileCookies(id, engine);
      check("the cookie editor's changes are saved", after.some((c) => c.name === "edited") && !after.some((c) => c.name === "imported"), after.map((c) => c.name));

      // Cloud sync: save on "computer A", wipe the folder ("computer B"), restore, open — still signed in
      const http = await import("http");
      const { prepareSnapshot, uploadSnapshot, restoreFromCloud } = await import("../electron/sync");
      const { profilesRoot } = await import("../electron/appSettings");
      let blobData: Buffer | null = null;
      const blobServer = http.createServer((req, res) => {
        if (req.method === "PUT") {
          const chunks: Buffer[] = [];
          req.on("data", (c: Buffer) => chunks.push(c));
          req.on("end", () => {
            blobData = Buffer.concat(chunks);
            res.end("ok");
          });
        } else {
          res.end(blobData ?? Buffer.alloc(0));
        }
      });
      await new Promise<void>((r) => blobServer.listen(0, "127.0.0.1", () => r()));
      const blobUrl = `http://127.0.0.1:${(blobServer.address() as { port: number }).port}/blob`;
      try {
        const key = Buffer.alloc(32, 7).toString("base64");
        const snap = await prepareSnapshot(id, "chromium", key);
        await uploadSnapshot(snap.handle, blobUrl);
        // Windows can hold a just-closed browser's files for a while on a busy computer
        const emptied = await until(() => {
          try {
            fs.rmSync(path.join(profilesRoot(), id), { recursive: true, force: true });
            return true;
          } catch {
            return false;
          }
        }, 60_000);
        if (!emptied) throw new Error("the profile folder is still in use after a minute");
        const r = await restoreFromCloud(id, "chromium", { id: "snap-e2e", sha256: snap.sha256, url: blobUrl }, key);
        check("restores the cloud copy into an empty folder", r.restored, r);

        const again = await launcher.launchProfile({ ...profile(id, engine, ua, proxyPort), cookie: null }, { automation: true });
        await until(() => launcher.isProfileRunning(id), 10000);
        const ws = again.automation!.wsEndpoint;
        const page = await cdpEval(ws, "localStorage.getItem('dl') + ' ' + document.cookie", { openUrl: `http://${SITE}/after-sync` });
        check("sign-ins and site storage came back from the cloud", typeof page === "string" && page.startsWith("sync-ok") && page.includes("synced=yes"), page);
        await launcher.stopProfile(id);
        await until(() => !launcher.isProfileRunning(id), 15000);
      } finally {
        blobServer.close();
      }
    }
  };

  try {
    if (findChrome()) {
      console.log("DiceCore (Chrome)");
      await runOne("chromium", "e2echrome0000001", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E", true);
      // headless: no window, still the profile's user-agent (not "HeadlessChrome")
      console.log("DiceCore headless");
      const hp = profile("e2eheadless00001", "chromium", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E", proxyPort);
      const refused = await launcher.launchProfile(hp, { headless: true }).then(
        () => "opened",
        (err: Error) => err.message,
      );
      check("headless needs automation", refused.includes("automation"), refused);
      const h = await launcher.launchProfile(hp, { automation: true, headless: true });
      check("headless opens with a DevTools endpoint", h.headless === true && h.automation?.protocol === "cdp", h);
      check("listed as headless", launcher.headlessIds().includes(hp.id));
      const hua = (await cdpEval(h.automation!.wsEndpoint, "navigator.userAgent", { urlPart: "start_page.html" })) as string;
      check("headless keeps the profile's user-agent", hua.includes("DiceLoginE2E") && !hua.includes("Headless"), hua);
      await launcher.stopProfile(hp.id);
      await until(() => !launcher.isProfileRunning(hp.id), 15000);

      // SSH proxy: the profile's pages go through an SSH server (ssh2's own server, on this computer)
      console.log("SSH proxy");
      {
        const ssh2 = await import("ssh2");
        const { Server, utils } = ((ssh2 as unknown as { default?: typeof ssh2 }).default ?? ssh2) as typeof ssh2;
        const forwarded: string[] = [];
        const sshServer = new Server({ hostKeys: [utils.generateKeyPairSync("ed25519").private] }, (client) => {
          client.on("authentication", (ctx) =>
            ctx.method === "password" && ctx.username === "e2e" && ctx.password === "ssh:p@ss" ? ctx.accept() : ctx.reject(["password"]),
          );
          client.on("ready", () =>
            client.on("tcpip", (accept, reject, info) => {
              forwarded.push(`${info.destIP}:${info.destPort}`);
              if (info.destIP !== SITE) return reject();
              const ch = accept();
              ch.once("data", () => ch.end("HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nConnection: close\r\n\r\n<!doctype html><title>via ssh</title>"));
            }),
          );
          client.on("error", () => undefined);
        });
        await new Promise<void>((r) => sshServer.listen(0, "127.0.0.1", r));
        const sshPort = (sshServer.address() as { port: number }).port;
        const sp = {
          ...profile("e2esshproxy00001", "chromium", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E", proxyPort),
          proxy: { type: "ssh", host: "127.0.0.1", port: sshPort, username: "e2e", password: "ssh:p@ss" },
          cookie: null,
        };
        const s = await launcher.launchProfile(sp, { automation: true, headless: true });
        // a headless profile has only its start page: open the site in a new tab
        const title = String(await cdpEval(s.automation!.wsEndpoint, "document.title", { openUrl: `http://${SITE}/ssh` }).catch((e: Error) => e.message));
        check("the page went through the SSH server (by name, not looked up on this computer)", forwarded.includes(`${SITE}:80`), forwarded.filter((f) => !/google|gstatic/.test(f)));
        check("the page the SSH server sent is shown", title === "via ssh", title);
        const wrong = await launcher.launchProfile({ ...sp, id: "e2esshproxy00002", proxy: { ...sp.proxy, password: "wrong" } }).then(
          () => "opened",
          (err: Error) => err.message,
        );
        check("a wrong SSH password stops the profile from opening (never without its proxy)", /refused the user name or password/.test(wrong), wrong);
        await launcher.stopProfile(sp.id);
        await until(() => !launcher.isProfileRunning(sp.id), 15000);
        sshServer.close();
      }

      // Arranging windows and the synchronizer: what is done in one window is done in the other
      console.log("Arrange windows and synchronizer");
      {
        const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E";
        const mk = (id: string) => ({ ...profile(id, "chromium", ua, proxyPort), tabs: [{ url: `http://${SITE}/form`, order: 1 }], cookie: null });
        const a = mk("e2esyncmain00001");
        const b = mk("e2esyncfollow001");
        await launcher.launchProfile(a);
        await launcher.launchProfile(b);
        const { ChromeWindow, arrangeWindows, startSync } = await import("../electron/windowSync");
        const wins = launcher.runningWindows().filter((w): w is InstanceType<typeof ChromeWindow> => w instanceof ChromeWindow);
        const wa = wins.find((w) => w.id === a.id)!;
        const wb = wins.find((w) => w.id === b.id)!;
        check("both profiles are listed as DiceCore windows", !!wa && !!wb, wins.map((w) => w.id));
        /** a session on the profile's form page once it has loaded */
        const formSession = async (cdp: typeof wa.cdp) => {
          for (let i = 0; i < 120; i++) {
            const { targetInfos } = await cdp.send<{ targetInfos: { targetId: string; type: string; url: string }[] }>("Target.getTargets");
            const t = targetInfos.find((x) => x.type === "page" && x.url.includes(`${SITE}/form`));
            if (t) {
              const { sessionId } = await cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId: t.targetId, flatten: true });
              const r = await cdp.send<{ result?: { value?: string } }>("Runtime.evaluate", { expression: "document.readyState + (document.getElementById('q') ? ' form' : '')", returnByValue: true }, 5000, sessionId);
              if (r.result?.value === "complete form") return sessionId;
              await cdp.send("Target.detachFromTarget", { sessionId }).catch(() => undefined);
            }
            await wait(500);
          }
          throw new Error("The form page didn't load");
        };
        const sa = await formSession(wa.cdp);
        const sb = await formSession(wb.cdp);
        const moved = await arrangeWindows([wa, wb], { x: 0, y: 0, width: 1280, height: 800 }, "grid");
        check("the two windows are arranged side by side", moved === 2, moved);
        await wait(1000);
        const sync = startSync(wa, [wb], () => undefined);
        await sync.ready; // the main window's pages listen before the first click
        const centre = async (sel: string) => {
          const r = await wa.cdp.send<{ result?: { value?: string } }>(
            "Runtime.evaluate",
            { expression: `(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return JSON.stringify([r.x + r.width / 2, r.y + r.height / 2]); })()`, returnByValue: true },
            5000,
            sa,
          );
          return JSON.parse(r.result!.value!) as [number, number];
        };
        const click = async ([x, y]: [number, number]) => {
          await wa.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }, 5000, sa);
          await wa.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }, 5000, sa);
        };
        await click(await centre("#q"));
        for (const ch of "hey") {
          await wa.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: ch, code: `Key${ch.toUpperCase()}`, text: ch, windowsVirtualKeyCode: ch.toUpperCase().charCodeAt(0) }, 5000, sa);
          await wa.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: ch, code: `Key${ch.toUpperCase()}`, windowsVirtualKeyCode: ch.toUpperCase().charCodeAt(0) }, 5000, sa);
        }
        await click(await centre("#go"));
        const read = async (cdp: typeof wa.cdp, session: string) =>
          (await cdp.send<{ result?: { value?: string } }>("Runtime.evaluate", { expression: "document.getElementById('out').textContent", returnByValue: true }, 5000, session)).result?.value;
        let followed: string | undefined;
        for (let i = 0; i < 40 && followed !== "hi hey"; i++) {
          await wait(250);
          followed = await read(wb.cdp, sb);
        }
        check("the main window itself got the clicks and typing", (await read(wa.cdp, sa)) === "hi hey", await read(wa.cdp, sa));
        // when it didn't: what the other window looked like (macOS covers and hides windows on a small screen)
        const why = async () => {
          const ev = (cdp: typeof wa.cdp, s: string, expression: string) =>
            cdp.send<{ result?: { value?: unknown } }>("Runtime.evaluate", { expression, returnByValue: true }, 3000, s).then((r) => r.result?.value, (e) => `error: ${String(e)}`);
          const bounds = async (w: typeof wa) => {
            const { targetInfos } = await w.cdp.send<{ targetInfos: { targetId: string; type: string; url: string }[] }>("Target.getTargets");
            const page = targetInfos.filter((t) => t.type === "page");
            const { windowId } = await w.cdp.send<{ windowId: number }>("Browser.getWindowForTarget", { targetId: page[0].targetId });
            const b = await w.cdp.send<{ bounds: unknown }>("Browser.getWindowBounds", { windowId });
            return { pages: page.map((t) => t.url), bounds: b.bounds };
          };
          const probe = await wb.cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5 }, 3000, sb).then(() => "ok", (e) => `error: ${String(e)}`);
          return JSON.stringify({
            screen: await ev(wa.cdp, sa, "[screen.width, screen.height, screen.availWidth, screen.availHeight]"),
            main: { ...(await bounds(wa)), visibility: await ev(wa.cdp, sa, "document.visibilityState") },
            follower: { ...(await bounds(wb)), visibility: await ev(wb.cdp, sb, "document.visibilityState"), focus: await ev(wb.cdp, sb, "document.hasFocus()"), q: await ev(wb.cdp, sb, "document.getElementById('q').value") },
            mouseProbe: probe,
          });
        };
        check("the other window did the same: clicked, typed \"hey\", clicked Go", followed === "hi hey", followed === "hi hey" ? followed : `${followed} ${await why().catch((e) => String(e))}`);
        const seenByPage = await wa.cdp.send<{ result?: { value?: unknown } }>("Runtime.evaluate", { expression: "typeof window.__dlq", returnByValue: true }, 5000, sa);
        check("the page's own scripts can't see the synchronizer", seenByPage.result?.value === "undefined", seenByPage.result?.value);
        await sync.stop();
        check("the synchronizer stops", !sync.running);
        for (const p of [a, b]) await launcher.stopProfile(p.id);
        await until(() => !launcher.isProfileRunning(a.id) && !launcher.isProfileRunning(b.id), 15000);
      }

      // automation: a no-code flow (real clicks and typing), the recorder, and a script in its sandbox
      console.log("Flows, recorder and scripts");
      const ap = profile("e2eflowrunner001", "chromium", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E", proxyPort);
      const ar = await launcher.launchProfile(ap, { automation: true, headless: true });
      const { runFlow } = await import("../electron/flowRunner");
      const { FlowRecorder } = await import("../electron/recorder");
      const cdpOf = launcher.runningInfo(ap.id)!.cdp!;
      const rec = new FlowRecorder(cdpOf);
      await rec.start();
      const shots = path.join(userData, "shots-e2e");
      const fr = await runFlow(
        cdpOf,
        [
          { type: "goto", url: `http://${SITE}/form` },
          { type: "waitFor", selector: "#q", timeoutMs: 10000 },
          { type: "type", selector: "#q", text: "{{profile.name}}", clear: true },
          { type: "click", selector: "#go" },
          { type: "extract", selector: "#out", saveAs: "out" },
          { type: "ifExists", selector: ".missing", then: [{ type: "stop", message: "should not happen" }], else: [{ type: "extract", selector: ".total", saveAs: "total" }] },
          { type: "repeat", times: 2, steps: [{ type: "scroll", pixels: 200 }] },
          { type: "screenshot", name: "after" },
        ],
        { vars: { "profile.name": "Shop 7" }, screenshotDir: shots, isCancelled: () => false, label: "e2e", keepTab: false },
      );
      check("a flow types, clicks and reads the page", fr.ok && fr.outputs.out === "hi Shop 7" && fr.outputs.total === "42.00", fr);
      check("a flow saves screenshots", fr.screenshots.length === 1 && fs.existsSync(fr.screenshots[0]));
      const recorded = await rec.stop();
      check(
        "the recorder turned the typing and the click into steps",
        recorded.some((s) => s.type === "type" && s.selector === "#q" && s.text === "Shop 7") && recorded.some((s) => s.type === "click" && s.selector === "#go"),
        recorded,
      );
      const bad = await runFlow(cdpOf, [{ type: "goto", url: `http://${SITE}/form` }, { type: "click", selector: "#nope" }], {
        vars: {},
        screenshotDir: shots,
        isCancelled: () => false,
        label: "e2e",
      });
      check("a failing step says which and why", !bad.ok && /^Step 2: /.test(bad.error ?? ""), bad.error);

      const { runCookieRobot } = await import("../electron/cookieRobot");
      const pagesBefore = seen.length;
      const robot = await runCookieRobot(cdpOf, {
        sites: [`http://${SITE}/robot`, "http://127.0.0.1:1/"],
        pagesPerSite: 2,
        minSeconds: 1,
        maxSeconds: 1,
        isCancelled: () => false,
      });
      const robotUrls = seen.slice(pagesBefore).map((x) => x.url).filter((u) => !u.includes("favicon"));
      check("Cookie Robot visits the sites, goes on after one that's down, and the cookies stay", robot.ok && robot.visited === 1 && robot.failed === 1 && robot.cookiesAfter > robot.cookiesBefore, robot);
      check("Cookie Robot follows a safe link, never sign out or a download", robotUrls.some((u) => u.includes("/robot/more")) && !robotUrls.some((u) => /logout|setup/.test(u)), robotUrls);
      let asked = 0;
      const stopped = await runCookieRobot(cdpOf, { sites: [`http://${SITE}/robot`], pagesPerSite: 1, minSeconds: 60, maxSeconds: 60, isCancelled: () => ++asked > 4 });
      check("Cookie Robot stops when cancelled", !stopped.ok && stopped.error === "Cancelled", stopped);

      const { scriptsDir, ensureScriptsDir, runScript } = await import("../electron/scriptRunner");
      ensureScriptsDir();
      fs.writeFileSync(
        path.join(scriptsDir(), "e2e-check.js"),
        `const fs = require("fs");
let outside = "allowed";
try { fs.readFileSync(${JSON.stringify(path.join(process.cwd(), "package.json"))}); } catch (e) { outside = e.code; }
const ws = new WebSocket(process.env.DICELOGIN_WS_ENDPOINT);
ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Browser.getVersion" }));
ws.onmessage = (m) => {
  const r = JSON.parse(m.data);
  console.log("DICELOGIN_RESULT " + JSON.stringify({ product: r.result.product, outside, profile: JSON.parse(process.env.DICELOGIN_PROFILE).name }));
  ws.close();
};`,
      );
      const sr = await runScript({
        taskId: "e2e-script",
        name: "e2e-check.js",
        wsEndpoint: ar.automation!.wsEndpoint,
        protocol: "cdp",
        profile: { id: ap.id, name: "Shop 7" },
        vars: {},
        timeoutMs: 30000,
      });
      check("a script drives the profile and reports a result", sr.ok && String(sr.result?.product).includes("Chrome") && sr.result?.profile === "Shop 7", sr);
      check("a script can't read DiceLogin's files", sr.result?.outside === "ERR_ACCESS_DENIED", sr.result);
      fs.writeFileSync(path.join(scriptsDir(), "e2e-slow.js"), "setTimeout(() => {}, 60000);");
      const slow = await runScript({ taskId: "e2e-slow", name: "e2e-slow.js", wsEndpoint: "", protocol: "cdp", profile: { id: ap.id, name: "x" }, vars: {}, timeoutMs: 1500 });
      check("scripts stop at their time limit", !slow.ok && /time limit/.test(slow.error ?? ""), slow.error);
      await launcher.stopProfile(ap.id);
      await until(() => !launcher.isProfileRunning(ap.id), 15000);

      // a quick (temporary) profile leaves nothing on the computer
      console.log("Quick profile");
      const qp = { ...profile("e2equickprofile01", "chromium", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E", proxyPort), quick: true, clearOnClose: "all" };
      const { profilesRoot: quickRoot } = await import("../electron/appSettings");
      const quickDir = path.join(quickRoot(), qp.id);
      await launcher.launchProfile(qp, { automation: true, headless: true });
      check("a quick profile's folder is marked, so a crash can't leave it behind", fs.existsSync(path.join(quickDir, ".dicelogin-quick")));
      await launcher.stopProfile(qp.id);
      await until(() => !fs.existsSync(quickDir), 20000);
      check("closing a quick profile deletes its folder", !fs.existsSync(quickDir));

      // extra protection: seeded canvas, native-looking functions, workers too
      console.log("Extra protection");
      const DRAW = `(() => { const c = document.createElement("canvas"); c.width = 220; c.height = 40; const x = c.getContext("2d"); x.fillStyle = "#f60"; x.fillRect(10, 5, 120, 25); x.fillStyle = "#069"; x.font = "16px Arial"; x.fillText("DiceLogin 123 <canvas>", 4, 22); return c.toDataURL(); })()`;
      const PROBE = `(async () => {
        const gl = document.createElement("canvas").getContext("webgl");
        const ext = gl && gl.getExtension("WEBGL_debug_renderer_info");
        const worker = await new Promise((res) => { const w = new Worker(URL.createObjectURL(new Blob(["postMessage(navigator.deviceMemory)"]))); w.onmessage = (e) => res(e.data); setTimeout(() => res("timeout"), 5000); });
        return JSON.stringify({
          a: ${DRAW}, b: ${DRAW},
          // the pixels read straight back (getImageData) — tells "the script didn't run" from "the export missed it"
          px: (() => { const c = document.createElement("canvas"); c.width = 220; c.height = 40; const x = c.getContext("2d"); x.fillStyle = "#f60"; x.fillRect(10, 5, 120, 25); x.fillStyle = "#069"; x.font = "16px Arial"; x.fillText("DiceLogin 123 <canvas>", 4, 22); let s = 0; const d = x.getImageData(0, 0, 220, 40).data; for (let i = 0; i < d.length; i++) s = (s * 31 + d[i]) >>> 0; return s; })(),
          ts: Function.prototype.toString.call(HTMLCanvasElement.prototype.toDataURL),
          tsts: Function.prototype.toString.toString(),
          name: HTMLCanvasElement.prototype.toDataURL.name, len: CanvasRenderingContext2D.prototype.getImageData.length,
          mem: navigator.deviceMemory, worker, gpu: navigator.gpu ? ((await navigator.gpu.requestAdapter()) ? "a graphics card" : "none") : "none",
          renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
          globals: Object.keys(window).filter((k) => /dice|__/i.test(k)),
        });
      })()`;
      const probe = async (id: string, protection: unknown) => {
        const pp = { ...profile(id, "chromium", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E", proxyPort), protection };
        const r = await launcher.launchProfile(pp, { automation: true, headless: true });
        // a new tab, like the sites a profile opens (paused until everything is set); the start page file is
        // a secure page (file://) — navigator.deviceMemory exists only on those
        const { profilesRoot } = await import("../electron/appSettings");
        const startFile = `file:///${path.join(profilesRoot(), id, "start_page.html").replace(/\\/g, "/")}`;
        const mark = trace?.length ?? 0;
        const out = JSON.parse((await cdpEval(r.automation!.wsEndpoint, PROBE, { openUrl: startFile })) as string);
        // how this probe's tab was set up — printed if a check below fails (by then the trace has moved on)
        out.tabLog = (trace ?? []).slice(mark);
        await launcher.stopProfile(id);
        await until(() => !launcher.isProfileRunning(id), 15000);
        return out;
      };
      const shield = { enabled: true, webgl: "masked", deviceMemory: 2 };
      const plain = await probe("e2eprotectoff001", null);
      const p1 = await probe("e2eprotectona001", { ...shield, seed: "a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1" });
      const p1again = await probe("e2eprotectona002", { ...shield, seed: "a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1" });
      const p2 = await probe("e2eprotectonb001", { ...shield, seed: "b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2" });
      const hsh = (v: string) => (v ? crypto.createHash("sha1").update(v).digest("hex").slice(0, 8) : "-");
      const shapes = { plain: [hsh(plain.a), hsh(plain.b)], p1: [hsh(p1.a), hsh(p1.b)], p1again: [hsh(p1again.a), hsh(p1again.b)], p2: [hsh(p2.a), hsh(p2.b)] };
      check("canvas: the same drawing gives the same result in a profile", p1.a === p1.b && p1.a === p1again.a, shapes);
      const differs = p1.a !== plain.a && p1.a !== p2.a && p2.a !== plain.a;
      check("canvas: different from the real one and from another profile", differs, {
        ...shapes,
        // per profile: the protection ran (memory 2) and noised getImageData — or not
        ran: { p1: [p1.mem, p1.px !== plain.px], p1again: [p1again.mem, p1again.px !== plain.px], p2: [p2.mem, p2.px !== plain.px] },
      });
      if (!differs) {
        for (const [name, pr] of [["p1", p1], ["p2", p2]] as const) {
          console.log(`      ${name}'s tab:`);
          for (const line of pr.tabLog as string[]) console.log(`        · ${line}`);
        }
      }
      check("without protection nothing changes", plain.a === plain.b && typeof plain.mem === "number" && plain.globals.length === 0, plain.mem);
      check("wrapped functions still look native", p1.ts === "function toDataURL() { [native code] }" && p1.tsts === "function toString() { [native code] }" && p1.name === "toDataURL" && p1.len === plain.len, [p1.ts, p1.tsts]);
      check("device memory, in pages and workers", p1.mem === 2 && p1.worker === 2, [p1.mem, p1.worker]);
      check("WebGPU hidden when the graphics card is masked", p1.gpu === "none", p1.gpu);
      check(
        "masked graphics card (or no WebGL in headless)",
        p1.renderer === null || /^ANGLE \(/.test(p1.renderer) && p1.renderer !== plain.renderer,
        [p1.renderer, plain.renderer],
      );
      check("no globals left behind", p1.globals.length === 0, p1.globals);
      // noise 2: what a site painted itself stays exact, a part reads like the whole, and drawings still differ
      {
        const EXACT = `(async () => {
          const make = () => { const c = document.createElement("canvas"); c.width = 300; c.height = 80; return [c, c.getContext("2d")]; };
          const [, f] = make(); f.fillStyle = "rgb(100,150,200)"; f.fillRect(0, 0, 300, 80); f.fillStyle = "rgb(9,8,7)"; f.fillRect(20, 20, 50, 30);
          let flat = 0; const d = f.getImageData(0, 0, 300, 80).data;
          for (let i = 0; i < d.length; i += 4) { const x = (i / 4) % 300, y = (i / 1200) | 0; if (d[i] !== (x >= 20 && x < 70 && y >= 20 && y < 50 ? 9 : 100)) flat++; }
          const [, t] = make(); t.font = "20px Arial"; t.fillText("DiceLogin 123 abcdefgh", 4, 40);
          const all = t.getImageData(0, 0, 300, 80).data; let parts = 0;
          for (let y = 20; y < 50; y++) for (let x = 0; x < 120; x++) { const p = t.getImageData(x, y, 1, 1).data; for (let k = 0; k < 4; k++) if (p[k] !== all[(y * 300 + x) * 4 + k]) parts++; }
          const b = new AudioBuffer({ length: 1000, sampleRate: 44100 }); b.getChannelData(0).fill(0.5); const level = b.getChannelData(0).filter((v) => v !== 0.5).length;
          return JSON.stringify({ flat, parts, level, text: Array.from(all).join().length ? all.reduce((s, v) => (s * 31 + v) >>> 0, 0) : 0 });
        })()`;
        const exact = async (id: string, protection: unknown) => {
          const pp = { ...profile(id, "chromium", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E", proxyPort), protection };
          const r = await launcher.launchProfile(pp, { automation: true, headless: true });
          const out = JSON.parse((await cdpEval(r.automation!.wsEndpoint, EXACT, { openUrl: `http://${SITE}/patched` })) as string);
          await wait(3000); // long enough for the check that the protection ran
          const open = await cdpEval(r.automation!.wsEndpoint, "document.title", { urlPart: "/patched" }).catch(() => "closed");
          await launcher.stopProfile(id);
          await until(() => !launcher.isProfileRunning(id), 15000);
          return { ...out, open };
        };
        const two = { enabled: true, noise: 2, webglImage: false };
        const e0 = await exact("e2eprotectexact0", null);
        const e1 = await exact("e2eprotectexact1", { ...two, seed: "a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1" });
        const e2 = await exact("e2eprotectexact2", { ...two, seed: "b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2" });
        check("flat colours and level sound stay exact", e1.flat === 0 && e1.level === 0 && e2.flat === 0, [e1, e2]);
        check("a part of a drawing reads like the whole", e1.parts === 0 && e2.parts === 0, [e1.parts, e2.parts]);
        check("text still differs per profile", new Set([e0.text, e1.text, e2.text]).size === 3, [e0.text, e1.text, e2.text]);
        check("a page with its own Function.prototype.toString stays open", e1.open === "patched" && e2.open === "patched", [e1.open, e2.open]);
      }
      // Chrome rarely starts a new tab without the script it accepted: DiceLogin sees it and reloads the page
      process.env.DICELOGIN_TEST_DROP_PROTECTION = "e2eprotectdrop01"; // the probe tab's address has the profile id
      // 1 GB: the value DiceLogin's own engine leaves to the script, so there is one to lose there too
      const dropped = await probe("e2eprotectdrop01", { ...shield, deviceMemory: 1, seed: "a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1" });
      delete process.env.DICELOGIN_TEST_DROP_PROTECTION;
      const tabLog = dropped.tabLog as string[];
      check(
        "a tab that started without protection is reloaded with it",
        // memory 1 comes only from the script; the drawing isn't compared with p1's: on Linux a reloaded tab draws
        // text a little differently from a new one (that would test Chrome, not DiceLogin)
        tabLog.some((l) => l.includes("protection script left out")) && tabLog.some((l) => l.includes("ran without protection: reloaded")) && dropped.mem === 1 && dropped.worker === 1 && dropped.a === dropped.b,
        { memory: dropped.mem, worker: dropped.worker, sameDrawingTwice: dropped.a === dropped.b, log: tabLog.filter((l) => /protection/.test(l)) },
      );
      // …and if it's still missing after the reload, the tab is closed (never left running without it)
      {
        const gp = { ...profile("e2eprotectgone01", "chromium", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E", proxyPort), protection: { ...shield, deviceMemory: 1, seed: "a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1" } };
        const r = await launcher.launchProfile(gp, { automation: true, headless: true });
        const { profilesRoot } = await import("../electron/appSettings");
        const startFile = `file:///${path.join(profilesRoot(), gp.id, "start_page.html").replace(/\\/g, "/")}`;
        const mark = trace?.length ?? 0;
        process.env.DICELOGIN_TEST_DROP_PROTECTION = `always:${gp.id}`;
        const sock = new WebSocket(r.automation!.wsEndpoint);
        await new Promise((res, rej) => {
          sock.onopen = res;
          sock.onerror = () => rej(new Error("CDP connection failed"));
        });
        let seq = 0;
        const replies = new Map<number, (v: Record<string, unknown>) => void>();
        sock.onmessage = (m) => {
          const msg = JSON.parse(String(m.data));
          replies.get(msg.id)?.(msg.result ?? {});
          replies.delete(msg.id);
        };
        const call = (method: string, params: Record<string, unknown> = {}) =>
          new Promise<Record<string, unknown>>((res) => {
            replies.set(++seq, res);
            sock.send(JSON.stringify({ id: seq, method, params }));
          });
        const { targetId } = (await call("Target.createTarget", { url: startFile })) as { targetId: string };
        const open = async () => ((await call("Target.getTargets")).targetInfos as { targetId: string }[]).some((t) => t.targetId === targetId);
        let closed = false;
        for (let i = 0; i < 160 && !closed; i++) {
          closed = !(await open());
          if (!closed) await wait(250);
        }
        sock.close();
        delete process.env.DICELOGIN_TEST_DROP_PROTECTION;
        const log = (trace ?? []).slice(mark).filter((l) => /protection/.test(l));
        const reports = (() => {
          try {
            return JSON.parse(fs.readFileSync(path.join(userData, "error-reports.json"), "utf8")) as { message: string; details: Record<string, unknown> }[];
          } catch {
            return [];
          }
        })();
        check(
          "a tab still without protection after the reload is closed (and the error is noted)",
          closed && log.some((l) => l.includes("after a reload: closed")) && reports.some((e) => e.message.includes("could not be added to a page")),
          { closed, log, reports: reports.map((e) => e.message).slice(-3) },
        );
        await launcher.stopProfile(gp.id);
        await until(() => !launcher.isProfileRunning(gp.id), 15000);
      }
      // the start page itself (it loads before DiceLogin attaches, then is reloaded with everything set).
      // Compared with the start page of a profile without protection: on Linux the first tab draws text a
      // little differently from later tabs, so comparing it with a new tab would test Chrome, not DiceLogin.
      const startProbe = async (id: string, protection: unknown) => {
        const sp = { ...profile(id, "chromium", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E", proxyPort), protection };
        const r = await launcher.launchProfile(sp, { automation: true, headless: true });
        const out = JSON.parse((await cdpEval(r.automation!.wsEndpoint, PROBE, { urlPart: "start_page.html" })) as string);
        await launcher.stopProfile(sp.id);
        await until(() => !launcher.isProfileRunning(sp.id), 15000);
        return out;
      };
      const plainStart = await startProbe("e2estartplain001", null);
      for (let i = 0; i < 3; i++) {
        const onStart = await startProbe(`e2estartpage000${i}`, { ...shield, seed: "a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1" });
        check(
          `the start page is protected too (run ${i + 1})`,
          onStart.mem === 2 && onStart.a === onStart.b && onStart.a !== plainStart.a && plainStart.a === plainStart.b,
          { memory: onStart.mem, sameDrawingTwice: onStart.a === onStart.b, differsFromNoProtection: onStart.a !== plainStart.a },
        );
      }

      // a profile moved to another account: its browser data leaves this computer — but never while it's open
      console.log("Profile moved to another account");
      {
        const { forgetProfiles } = await import("../electron/sync");
        const { profilesRoot } = await import("../electron/appSettings");
        const mp = profile("e2emovedaway0001", "chromium", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E", proxyPort);
        const chromeDir = path.join(profilesRoot(), mp.id);
        const firefoxDir = path.join(profilesRoot(), `${mp.id}-firefox`);
        await launcher.launchProfile(mp, { automation: true, headless: true });
        fs.mkdirSync(firefoxDir, { recursive: true });
        fs.writeFileSync(path.join(firefoxDir, "prefs.js"), "// e2e");
        const whileOpen = await forgetProfiles([mp.id]);
        check("an open profile's data stays (deleted after it closes)", whileOpen.length === 0 && fs.existsSync(chromeDir) && fs.existsSync(firefoxDir), whileOpen);
        await launcher.stopProfile(mp.id);
        await until(() => !launcher.isProfileRunning(mp.id), 15000);
        // Chrome may hold a file a moment after it exits (Windows): the app tries again on its next look
        let removed: string[] = [];
        for (let i = 0; i < 20 && (fs.existsSync(chromeDir) || !removed.length); i++) {
          removed = await forgetProfiles([mp.id]).catch(() => []);
          if (fs.existsSync(chromeDir)) await wait(500);
        }
        check("a closed profile's data is deleted (DiceCore and DiceFox folders)", removed.includes(mp.id) && !fs.existsSync(chromeDir) && !fs.existsSync(firefoxDir), {
          removed,
          chrome: fs.existsSync(chromeDir),
          firefox: fs.existsSync(firefoxDir),
        });
        const again = await forgetProfiles([mp.id]);
        check("deleting again is harmless", again.includes(mp.id), again);
      }

      // browser customization: Chrome keeps what DiceLogin wrote (it rewrites both files when it closes)
      console.log("DiceCore browser settings");
      const dlDir = path.join(userData, "downloads-e2e");
      const cp = {
        ...profile("e2echromeprefs01", "chromium", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 DiceLoginE2E", proxyPort),
        browserPrefs: {
          bookmarks: [
            { name: "E2E shop", url: "https://shop.dicelogin.test/", folder: "" },
            { name: "E2E mail", url: "https://mail.dicelogin.test/", folder: "E2E folder" },
          ],
          downloadDir: dlDir,
          themeColor: "#1a73e8",
          thirdPartyCookies: "block",
          popups: "block",
        },
      };
      await launcher.launchProfile(cp, { automation: true, headless: true });
      await wait(1500);
      await launcher.stopProfile(cp.id);
      await until(() => !launcher.isProfileRunning(cp.id), 15000);
      await wait(1000);
      const { profilesRoot } = await import("../electron/appSettings");
      const cdir = path.join(profilesRoot(), cp.id, "Default");
      const bm = fs.readFileSync(path.join(cdir, "Bookmarks"), "utf8");
      check("Chrome kept DiceLogin's bookmarks (and the folder)", bm.includes("shop.dicelogin.test") && bm.includes("E2E folder") && bm.includes("mail.dicelogin.test"));
      const cprefs = JSON.parse(fs.readFileSync(path.join(cdir, "Preferences"), "utf8"));
      check("Chrome kept the download folder", cprefs.download?.default_directory === dlDir, cprefs.download);
      check("Chrome kept 'block third-party cookies'", cprefs.profile?.cookie_controls_mode === 1, cprefs.profile?.cookie_controls_mode);
      check("the download folder was created", fs.existsSync(dlDir));
    } else {
      console.log("DiceCore (Chrome) — skipped, Chrome not installed");
    }
    // DiceCore engine (Chrome for Testing) — only when a folder with a downloaded engine is given
    if (process.env.DICELOGIN_E2E_ENGINES) {
      const { setEnginesDir, listInstalled } = await import("../electron/engines");
      setEnginesDir(process.env.DICELOGIN_E2E_ENGINES);
      const engine = listInstalled()[0];
      if (engine) {
        console.log(`DiceCore engine ${engine.version}`);
        const p = { ...profile("e2eengine0000001", "chromium", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36", proxyPort), browserVersion: engine.major, versionMode: "manual" };
        const r = await launcher.launchProfile(p, { automation: true });
        const v = (await cdpEval(
          r.automation!.wsEndpoint,
          "navigator.userAgentData.getHighEntropyValues(['fullVersionList']).then(h => navigator.userAgent + ' | ' + h.fullVersionList.map(b => b.brand + '/' + b.version).join(','))",
          { urlPart: "start_page.html" },
        )) as string;
        check(`a ${engine.major} profile runs Chrome ${engine.major} (user-agent and Client Hints)`, v.includes(`Chrome/${engine.major}.0.0.0`) && v.includes(`Google Chrome/${engine.version}`), v);
        await launcher.stopProfile(p.id);
        await until(() => !launcher.isProfileRunning(p.id), 15000);
        const missing = await launcher.launchProfile({ ...p, id: "e2eengine0000002", browserVersion: 99 }).then(
          () => "opened",
          (err: Error) => err.message,
        );
        check("a version that can't be downloaded says so", missing.includes("isn’t available to download"), missing);
      }
    }
    if (findFirefox()) {
      console.log("DiceFox (Firefox)");
      await runOne("firefox", "e2efirefox000001", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:160.0) Gecko/20100101 Firefox/160.0 DiceLoginE2E", false);

      // the window tools on DiceFox: arrange, and the synchronizer (through dicelogin.cfg in the engine)
      console.log("DiceFox windows and synchronizer");
      {
        const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:160.0) Gecko/20100101 Firefox/160.0 DiceLoginE2E";
        const mk = (id: string) => ({ ...profile(id, "firefox", ua, proxyPort), tabs: [{ url: `http://${SITE}/fxform`, order: 1 }], cookie: null });
        const a = mk("e2efxsyncmain001");
        const b = mk("e2efxsyncfollow1");
        await launcher.launchProfile(a);
        await launcher.launchProfile(b);
        const { FirefoxWindow, arrangeWindows, startSync } = await import("../electron/windowSync");
        const wins = launcher.runningWindows().filter((w): w is InstanceType<typeof FirefoxWindow> => w instanceof FirefoxWindow);
        const wa = wins.find((w) => w.id === a.id);
        const wb = wins.find((w) => w.id === b.id);
        if (!wa || !wb) {
          console.log("  skipped: this Firefox doesn't have DiceLogin's script (DICELOGIN_E2E_FIREFOX=download uses the DiceFox engine)");
        } else {
          // the start page is the first tab, the form the second
          const tabsOf = async (w: typeof wa) => (await w.control.request({ t: "tabs" })).tabs ?? [];
          const formTab = async (w: typeof wa) => {
            const tabs = await tabsOf(w).catch(() => []);
            const i = tabs.findIndex((t) => t.href.includes("/fxform"));
            return i < 0 ? undefined : { ...tabs[i], index: i };
          };
          const waitTab = async (w: typeof wa, ok: (t: { href: string; title: string; s: [number, number] }) => boolean) => {
            for (let i = 0; i < 80; i++) {
              const t = await formTab(w);
              if (t && ok(t)) return t;
              await wait(250);
            }
            return formTab(w);
          };
          const ready = await waitTab(wa, (t) => t.title === "fxform");
          const readyB = await waitTab(wb, (t) => t.title === "fxform");
          check("DiceFox windows answer the window tools", ready?.title === "fxform" && readyB?.title === "fxform", { ready, readyB });
          const tab = ready?.index ?? 0;
          const moved = await arrangeWindows([wa, wb], { x: 0, y: 0, width: 1280, height: 800 }, "grid");
          check("the two DiceFox windows are arranged side by side", moved === 2, moved);
          await wait(1000);
          const sync = startSync(wa, [wb], () => undefined);
          await sync.ready;
          // a person in the main window: click the field, type "hey" (real input in the main window, which it notes)
          const size = (await formTab(wa))?.s ?? [800, 600];
          const keys = [..."hey"].flatMap((ch) => [
            { k: "keydown" as const, key: ch, code: `Key${ch.toUpperCase()}`, kc: ch.toUpperCase().charCodeAt(0), m: 0, loc: 0 },
            { k: "keyup" as const, key: ch, code: `Key${ch.toUpperCase()}`, kc: ch.toUpperCase().charCodeAt(0), m: 0, loc: 0 },
          ]);
          await wa.replay(tab, [
            { k: "mousedown", x: 40, y: 18, b: 0, c: 1, m: 0, s: size },
            { k: "mouseup", x: 40, y: 18, b: 0, c: 1, m: 0, s: size },
            ...keys,
          ]);
          const mainTab = await waitTab(wa, (t) => t.title === "hi hey");
          const followTab = await waitTab(wb, (t) => t.title === "hi hey");
          check("the DiceFox main window got the click and typing", mainTab?.title === "hi hey", mainTab?.title);
          // when it didn't: both windows' tabs (address, title, shown, size), to see where the input went
          const fxWhy = async () => JSON.stringify({ main: await tabsOf(wa).catch((e) => String(e)), follower: await tabsOf(wb).catch((e) => String(e)) });
          check("the other DiceFox window did the same: clicked the field and typed \"hey\"", followTab?.title === "hi hey", followTab?.title === "hi hey" ? followTab?.title : `${followTab?.title} ${await fxWhy()}`);
          // going to an address in the main window's front tab (no input just before): the other goes there too
          await wait(1800);
          const front = (await tabsOf(wa)).findIndex((t) => t.v);
          await wa.replay(front, [], `http://${SITE}/fxform?n=2`);
          let went: { href: string } | undefined;
          for (let i = 0; i < 60 && !went?.href.includes("?n=2"); i++) {
            await wait(250);
            went = (await tabsOf(wb))[front];
          }
          check("a new address in the main window is opened in the other", !!went?.href.includes("?n=2"), went?.href);
          await sync.stop();
          check("the DiceFox synchronizer stops", !sync.running);
        }
        for (const p of [a, b]) await launcher.stopProfile(p.id);
        await until(() => !launcher.isProfileRunning(a.id) && !launcher.isProfileRunning(b.id), 15000);
      }

      // automation through WebDriver BiDi (Puppeteer protocol: "webDriverBiDi", Selenium 4)
      console.log("DiceFox automation (WebDriver BiDi)");
      const fp = profile("e2efirefoxbidi01", "firefox", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:160.0) Gecko/20100101 Firefox/160.0 DiceLoginE2E", proxyPort);
      const fr = await launcher.launchProfile(fp, { automation: true, headless: true });
      const fa = fr.automation;
      check("BiDi endpoint on 127.0.0.1", !!fa && fa.protocol === "webDriverBiDi" && /^ws:\/\/127\.0\.0\.1:\d+\/session$/.test(fa.wsEndpoint), fa);
      let fxConsistency: unknown;
      const bidi = await new Promise<string>((resolve) => {
        const ws = new WebSocket(fa!.wsEndpoint);
        // a brand-new profile on a slow machine can take a while to answer
        const t = setTimeout(() => resolve("timeout"), 45000);
        ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "session.new", params: { capabilities: {} } }));
        let tries = 0;
        let seen = "";
        ws.onmessage = (m) => {
          const msg = JSON.parse(String(m.data));
          if (msg.id === 1) ws.send(JSON.stringify({ id: 2, method: "browsingContext.getTree", params: {} }));
          if (msg.id === 2) {
            if (msg.type !== "success") {
              clearTimeout(t);
              ws.close();
              return resolve(JSON.stringify(msg));
            }
            seen = `contexts:${msg.result.contexts.length}`;
            // the same page / worker / iframe check as DiceCore, once the site's tab has loaded
            const site = (msg.result.contexts as { context: string; url: string }[]).find((c) => c.url.includes(SITE));
            if (!site && ++tries < 40) return void setTimeout(() => ws.send(JSON.stringify({ id: 2, method: "browsingContext.getTree", params: {} })), 500);
            if (!site) {
              clearTimeout(t);
              ws.close();
              return resolve(seen);
            }
            ws.send(
              JSON.stringify({
                id: 3,
                method: "script.evaluate",
                params: { expression: `new Promise((r) => { const go = () => r(${CONSISTENCY_EXPR}); document.readyState === "complete" ? go() : addEventListener("load", go); })`, target: { context: site.context }, awaitPromise: true },
              }),
            );
          }
          if (msg.id === 3) {
            clearTimeout(t);
            ws.close();
            fxConsistency = msg.type === "success" ? msg.result.result?.value : JSON.stringify(msg);
            resolve(seen);
          }
        };
        ws.onerror = () => resolve("socket error");
      });
      check("a BiDi session starts and sees the open tabs", bidi.startsWith("contexts:") && bidi !== "contexts:0", bidi);
      if (fxConsistency === undefined) check("DiceFox: the consistency check ran", false, bidi);
      else {
        const same = (() => {
          try {
            return inconsistencies(fxConsistency);
          } catch {
            return { text: String(fxConsistency), main: {} as Record<string, unknown> };
          }
        })();
        check("DiceFox: a Worker and a new iframe say the same as the page", same.text === "", same.text);
        // stock Firefox keeps this computer's time zone and can only lower the CPU count; the stealth engine sets both
        const stealthFx = /^camoucat(\.exe)?$/i.test(path.basename(findFirefox() ?? ""));
        const cores = stealthFx ? 6 : Math.min(6, os.cpus().length);
        check("DiceFox: … and they say the profile's values", same.main.cores === cores && String(same.main.langs).startsWith("de-DE") && (!stealthFx || same.main.tz === "Asia/Tokyo"), same.main);
      }
      await launcher.stopProfile(fp.id);
      await until(() => !launcher.isProfileRunning(fp.id), 15000);

      // bookmarks: imported on the first open, then updated in places.sqlite while Firefox is closed
      console.log("DiceFox bookmarks");
      const { sqlite } = await import("../electron/firefox");
      const { profilesRoot } = await import("../electron/appSettings");
      const { firefoxUrlHash } = await import("../electron/browserPrefs");
      const bp = profile("e2efirefoxprefs1", "firefox", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:160.0) Gecko/20100101 Firefox/160.0 DiceLoginE2E", proxyPort);
      const places = () => {
        const db = new (sqlite().DatabaseSync)(path.join(profilesRoot(), `${bp.id}-firefox`, "places.sqlite"));
        try {
          const marks = db
            .prepare("SELECT b.title AS title, p.url AS url FROM moz_bookmarks b JOIN moz_places p ON p.id = b.fk WHERE b.type = 1")
            .all() as { title: string; url: string }[];
          const hashes = db.prepare("SELECT url, url_hash FROM moz_places").all() as { url: string; url_hash: number | bigint }[];
          return { marks, hashes };
        } finally {
          db.close();
        }
      };
      // Firefox keeps places.sqlite locked while it runs, so the table is checked after it closes
      const placesFile = path.join(profilesRoot(), `${bp.id}-firefox`, "places.sqlite");
      let notReady = "";
      const hasTable = () => {
        if (!fs.existsSync(placesFile)) {
          notReady = "no places.sqlite";
          return false;
        }
        try {
          const db = new (sqlite().DatabaseSync)(placesFile);
          try {
            const ok = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'moz_bookmarks'").get();
            notReady = ok ? "" : "places.sqlite has no moz_bookmarks";
            return ok;
          } finally {
            db.close();
          }
        } catch (err) {
          notReady = (err as Error).message;
          return false;
        }
      };
      // what the profile folder held, for the log when Firefox didn't get as far as its database
      const profileFiles = () => {
        const dir = path.dirname(placesFile);
        return fs.existsSync(dir)
          ? fs
              .readdirSync(dir)
              .filter((f) => fs.statSync(path.join(dir, f)).isFile())
              .map((f) => `${f} ${fs.statSync(path.join(dir, f)).size}`)
              .join(", ")
          : "no profile folder";
      };
      const openClose = async (prefs: unknown) => {
        // a first start sets up Firefox's databases; a slow machine (CI) can close it before that is done —
        // DiceLogin then treats the profile as new on the next open, so open it again with more time
        for (let attempt = 1; attempt <= 3; attempt++) {
          seen.length = 0;
          await launcher.launchProfile({ ...bp, browserPrefs: prefs }, { automation: true, headless: true });
          // wait until Firefox has started writing its bookmarks database (up to a minute on a slow machine),
          // then give it a moment to finish setting it up
          const wal = `${placesFile}-wal`;
          const started = Date.now();
          await until(() => (fs.existsSync(wal) && fs.statSync(wal).size > 0) || !launcher.isProfileRunning(bp.id), 60000);
          console.log(`    (database started after ${((Date.now() - started) / 1000).toFixed(1)}s, Firefox ${launcher.isProfileRunning(bp.id) ? "running" : "not running"})`);
          await wait(4000);
          await launcher.stopProfile(bp.id);
          await until(() => !launcher.isProfileRunning(bp.id), 20000);
          await wait(1500);
          if (hasTable()) return;
          // did its page load at all (a visit makes Firefox open its history database)?
          console.log(
            `    (Firefox closed before its bookmarks database was ready: ${notReady}; its page ${seen.some((x) => x.ua) ? "loaded" : "never reached the proxy"}; files: ${profileFiles()} — opening again)`,
          );
        }
      };
      await openClose({ bookmarks: [{ name: "FX first", url: "https://first.dicelogin.test/", folder: "" }] });
      const first = places();
      check("first open imports the bookmarks", first.marks.some((m) => m.url === "https://first.dicelogin.test/"), first.marks);
      await openClose({ bookmarks: [{ name: "FX second", url: "https://second.dicelogin.test/", folder: "FX folder" }] });
      const second = places();
      check("the first-open bookmarks were replaced, not left behind", !second.marks.some((m) => m.url === "https://first.dicelogin.test/"), second.marks);
      check("later opens add DiceLogin's new bookmarks", second.marks.some((m) => m.url === "https://second.dicelogin.test/" && m.title === "FX second"), second.marks);
      const wrong = second.hashes.filter((h) => BigInt(h.url_hash) !== firefoxUrlHash(h.url));
      check("URL hashes match Firefox's own", second.hashes.length > 1 && !wrong.length, wrong.slice(0, 3));
    } else {
      console.log("DiceFox (Firefox) — skipped, Firefox not installed");
    }

    // DiceLogin's own engines: nothing installed on the computer — DiceCore and DiceFox download by
    // themselves the first time a profile opens (DICELOGIN_E2E_DOWNLOAD=1, about 250 MB)
    if (process.env.DICELOGIN_E2E_DOWNLOAD) {
      console.log("Own engines (downloaded by DiceLogin)");
      delete process.env.DICELOGIN_SYSTEM_BROWSERS;
      // the Firefox the tests above used (DICELOGIN_E2E_FIREFOX) mustn't stand in for the download
      const fxPath = process.env.FIREFOX_PATH;
      delete process.env.FIREFOX_PATH;
      const engines = await import("../electron/engines");
      // the standard DiceFox here (its stealth engine is tested above with DICELOGIN_E2E_FIREFOX=stealth)
      const settingsMod = await import("../electron/appSettings");
      settingsMod.writeSettings({ ...settingsMod.readSettings(), stealthFox: false });
      const enginesDir = path.join(userData, "engines e2e");
      engines.setEnginesDir(enginesDir);
      const progress: string[] = [];
      engines.onEngineProgress((p) => progress.push(`${p.engine}:${p.stage}`));
      for (const engine of ["chromium", "firefox"] as const) {
        seen.length = 0;
        const stable = (await engines.listAvailable(engine)).find((a) => a.stable)!;
        const name = engine === "firefox" ? "DiceFox" : "DiceCore";
        const ua =
          engine === "firefox"
            ? "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0"
            : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
        const p = { ...profile(`e2eown${engine.slice(0, 6)}00001`.slice(0, 16), engine, ua, proxyPort), versionMode: "auto" };
        const t0 = Date.now();
        await launcher.launchProfile(p, { automation: true, headless: true });
        const secs = ((Date.now() - t0) / 1000).toFixed(0);
        const installed = engines.listInstalled(false, engine);
        check(`${name} downloaded by itself and opened (${secs}s)`, launcher.isProfileRunning(p.id) && installed[0]?.major === stable.major, installed);
        check(`${name} runs from DiceLogin's own folder`, !!installed[0] && installed[0].exe.startsWith(enginesDir), installed[0]?.exe);
        check(`${name}: progress was reported`, progress.some((x) => x === `${engine}:download`) && progress.some((x) => x === `${engine}:extract`));
        await until(() => seen.some((x) => x.ua), 30000);
        const sent = seen.find((x) => x.ua)?.ua ?? "";
        const want = engine === "firefox" ? `Firefox/${stable.major}.0` : `Chrome/${stable.major}.0.0.0`;
        check(`${name}: the user-agent says version ${stable.major}`, sent.includes(want), sent);
        if (engine === "firefox") {
          const dist = path.join(path.dirname(installed[0].exe), process.platform === "darwin" ? "../Resources/distribution" : "distribution", "policies.json");
          check("DiceFox: Firefox's own updates are turned off", fs.existsSync(dist) && fs.readFileSync(dist, "utf8").includes("DisableAppUpdate"), dist);
        }
        await launcher.stopProfile(p.id);
        await until(() => !launcher.isProfileRunning(p.id), 20000);
        // a second open uses the engine that's there — no new download
        const before = progress.length;
        await launcher.launchProfile(p, { automation: true, headless: true });
        check(`${name}: opening again doesn't download again`, progress.length === before && launcher.isProfileRunning(p.id));
        await launcher.stopProfile(p.id);
        await until(() => !launcher.isProfileRunning(p.id), 20000);
      }
      process.env.DICELOGIN_SYSTEM_BROWSERS = "1";
      if (fxPath) process.env.FIREFOX_PATH = fxPath;
      settingsMod.writeSettings({ ...settingsMod.readSettings(), stealthFox: true });
    }
  } catch (err) {
    failed++;
    console.log(`  ✗ ${(err as Error).message}`);
    await chromeLogs().catch(() => undefined);
  } finally {
    for (const id of launcher.runningIds()) await launcher.stopProfile(id).catch(() => undefined);
    await until(() => launcher.runningIds().length === 0, 15000);
    await proxy.close(true);
    try {
      fs.rmSync(userData, { recursive: true, force: true });
    } catch {
      /* Windows may still hold a file for a moment */
    }
    console.log(failed ? `\n${failed} check(s) failed` : "\nAll launcher checks passed");
    writeSummary();
    app.exit(failed ? 1 : 0);
  }
});
