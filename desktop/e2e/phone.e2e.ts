// E2E — what a site sees from its very first script on, and whether Android and iOS profiles are phones,
// with profiles opened by the real launcher.
//   npm run test:e2e        (skips a browser that isn't installed; E2E_PHONE=first|android|ios|firefox runs one part)
import { app } from "electron";
import fs from "fs";
import http from "http";
import type { AddressInfo } from "net";
import os from "os";
import path from "path";

const userData = fs.mkdtempSync(path.join(os.tmpdir(), "dicelogin-phone-"));
app.setPath("userData", userData);
app.on("window-all-closed", () => undefined);
process.env.DICELOGIN_SYSTEM_BROWSERS = "1";

let failed = 0;
// on a failure: how the tabs were set up (geo.ts)
process.env.DICELOGIN_CDP_TRACE = "1";
let trace: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${!ok ? ` — got ${JSON.stringify(detail)}` : ""}`);
  if (!ok) for (const line of trace.slice(-60)) console.log(`      · ${line}`);
};
const part = (name: string) => !process.env.E2E_PHONE || process.env.E2E_PHONE === name;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(get: () => Promise<T> | T, ok: (v: T) => boolean, ms = 30_000): Promise<T> => {
  const end = Date.now() + ms;
  let v = await get();
  while (!ok(v) && Date.now() < end) {
    await wait(250);
    v = await get();
  }
  return v;
};

// a site with a phone layout, like most
const PAGE = `<!doctype html><title>phone</title><meta name="viewport" content="width=device-width, initial-scale=1">
<script>window.first=[navigator.platform,innerWidth,screen.width,devicePixelRatio,navigator.maxTouchPoints,"ontouchstart" in window].join(" ");window.values=[navigator.platform,Intl.DateTimeFormat().resolvedOptions().timeZone,navigator.hardwareConcurrency,screen.width,!!Function.prototype.toString.toString().includes("native")].join(" ");fetch("/seen?"+encodeURIComponent([location.pathname,first,values].join("|")))</script>
<style>body{margin:0;background:#cfe}#menu{display:none}@media (max-width:600px){body{background:#fdc}#menu{display:block}}</style>
<div id="menu">Phone menu</div><button id="go" style="display:block;width:200px;height:60px">Go</button><p id="out"></p><div style="height:3000px"></div>
<script>window.seen=[];for(const t of ["pointerdown","touchstart","click"])document.getElementById("go").addEventListener(t,(e)=>{seen.push(t+(e.pointerType?":"+e.pointerType:""));document.getElementById("out").textContent=seen.join(" ")})</script>`;

const PROBE = `JSON.stringify({ url: location.href, ready: document.readyState, w: innerWidth, h: innerHeight, sw: screen.width, sh: screen.height, dpr: devicePixelRatio, menu: !!document.getElementById("menu") && getComputedStyle(document.getElementById("menu")).display, coarse: matchMedia("(pointer: coarse)").matches, hover: matchMedia("(hover: hover)").matches, touch: navigator.maxTouchPoints, events: "ontouchstart" in window, portrait: matchMedia("(orientation: portrait)").matches, platform: navigator.platform, mobile: navigator.userAgentData ? navigator.userAgentData.mobile : null })`;
type Probe = { url: string; ready: string; w: number; h: number; sw: number; sh: number; dpr: number; menu: string | false; coarse: boolean; hover: boolean; touch: number; events: boolean; portrait: boolean; platform: string; mobile: boolean | null };

const UA = {
  android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Mobile Safari/537.36",
  ios: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/146.0.0.0 Mobile/15E148 Safari/604.1",
  firefox: "Mozilla/5.0 (Android 14; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0",
};

void app.whenReady().then(async () => {
  const launcher = await import("../electron/launcher");
  const { runFlow } = await import("../electron/flowRunner");
  const { cdpTrace, openTab, setUpTargets } = await import("../electron/geo");
  trace = cdpTrace;
  /** what each page's own first script saw, told by the page itself (attaching to a tab that's loading changes it) */
  const reports = new Map<string, { first: string; values: string }>();
  const reported = async (at: string) => (await until(() => reports.get(at), (v) => !!v)) ?? { first: "nothing", values: "nothing" };
  const asked: string[] = [];
  const agents: string[] = [];
  const server = http.createServer((req, res) => {
    if (req.url?.startsWith("/seen?")) {
      const [at, first, values] = decodeURIComponent(req.url.slice(6)).split("|");
      reports.set(at, { first, values });
      return void res.end();
    }
    asked.push(String(req.url));
    agents.push(String(req.headers["user-agent"]));
    res.setHeader("content-type", "text/html");
    res.end(PAGE);
  });
  await new Promise<void>((r) => server.listen(0, r)); // all addresses: "localhost" may be ::1
  const site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const profile = (id: string, phone: "android" | "ios", browserType = "chromium", userAgent = UA[phone]) => ({
    id,
    number: 3,
    name: id,
    remark: "",
    browserType,
    browserVersion: 146,
    os: phone,
    osVersion: phone === "ios" ? "17" : "14",
    userAgent,
    proxy: null,
    platforms: [],
    tabs: [{ url: `${site}/first`, order: 1 }],
    fingerprint: { screenResolution: "real" },
    cookie: null,
    extensions: [],
  });

  /** a session on the tab with this address, over the launcher's own pipe */
  const tab = async (id: string, part: string) => {
    const cdp = launcher.runningInfo(id)?.cdp;
    if (!cdp) throw new Error("no DevTools pipe");
    const find = async () =>
      (await cdp.send<{ targetInfos: { targetId: string; type: string; url: string }[] }>("Target.getTargets")).targetInfos.find((t) => t.type === "page" && t.url.includes(part));
    const t = await until(find, (x) => !!x);
    if (!t) {
      const open = (await cdp.send<{ targetInfos: { type: string; url: string }[] }>("Target.getTargets")).targetInfos.filter((x) => x.type === "page");
      throw new Error(`no tab with ${part} (open: ${open.map((x) => x.url.slice(-40)).join(", ")}; pages asked for: ${asked.join(" ")})`);
    }
    // attaching to a tab while DiceLogin is still setting it up lets its page run too early
    await until(() => setUpTargets.has(t.targetId), (done) => done);
    const { sessionId } = await cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId: t.targetId, flatten: true });
    const send = <T>(method: string, params: Record<string, unknown> = {}, ms = 30_000) => cdp.send<T>(method, params, ms, sessionId);
    const evaluate = async <T>(expression: string) => (await send<{ result?: { value?: T } }>("Runtime.evaluate", { expression, returnByValue: true })).result?.value as T;
    const probe = () => until(async () => JSON.parse(await evaluate<string>(PROBE)) as Probe, (p) => p.url.includes(part) && p.ready === "complete" && p.w > 0);
    return { cdp, targetId: t.targetId, send, evaluate, probe };
  };
  const first = (id: string) => {
    const cdp = launcher.runningInfo(id)?.cdp;
    if (!cdp) throw new Error("no DevTools pipe");
    return cdp;
  };
  const close = async (id: string) => {
    await launcher.stopProfile(id);
    await until(() => launcher.isProfileRunning(id), (on) => !on);
  };
  const isPhone = (p: Probe, w: number, h: number, dpr: number) =>
    p.w === w && p.h < h && p.h > p.w && p.sw === w && p.sh === h && Math.abs(p.dpr - dpr) < 0.01 && p.coarse && !p.hover && p.touch === 5 && p.events && p.portrait;

  try {
    if (part("first")) {
      console.log("A site's first script (DiceCore)");
      const m = {
        ...profile("e2efirstscript001", "android"),
        os: "mac",
        osVersion: "15",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
        fingerprint: { timezone: "custom", timezoneCustom: "Pacific/Auckland", screenResolution: "custom", customResolutionValue: "1512x982@2", cpuMode: "custom", cpuCore: "6" },
      };
      const want = "MacIntel Pacific/Auckland 6 1512 true";
      await launcher.launchProfile(m, { automation: true });
      const values = async (address: string) => {
        const got = (await reported(address)).values;
        const t = await tab(m.id, address);
        await t.probe();
        return { t, got };
      };
      const own = await values("/first");
      check("a start page sees the profile's values, never this computer's", own.got === want, own.got);
      // most links that open a new tab have no opener, and Chrome then starts a new process for it
      const opened = Date.now();
      await own.t.evaluate(`document.body.insertAdjacentHTML("afterbegin", '<a href="${site.replace("127.0.0.1", "localhost")}/link" target="_blank" style="position:fixed;inset:0;background:#eee">link</a>')`);
      // clicked as a person would (a user gesture); a mouse event from DevTools doesn't reach a window in the background on macOS
      await own.t.send("Runtime.evaluate", { expression: `document.querySelector("a").click()`, userGesture: true });
      const link = await values("/link");
      check("so does a link that opens in a new tab", link.got === want, link.got);
      console.log(`    (it opened in ${((Date.now() - opened) / 1000).toFixed(1)}s)`);
      await link.t.send("Page.navigate", { url: `${site}/next` });
      const next = await values("/next");
      check("and the next site in the same tab", next.got === want, next.got);
      const flow = await runFlow(first(m.id), [{ type: "goto", url: `${site}/flow` }, { type: "waitFor", selector: "#go", timeoutMs: 10_000 }], {
        vars: {},
        screenshotDir: userData,
        label: "first",
        isCancelled: () => false,
        keepTab: true,
      });
      const inFlow = await values("/flow");
      check("and a page a flow opens", flow.ok && inFlow.got === want, { flow, got: inFlow.got });
      await close(m.id);
      reports.clear();
    }

    if (part("android")) {
      console.log("Android profile (DiceCore)");
      const a = profile("e2ephoneandroid01", "android");
      await launcher.launchProfile(a, { automation: true });
      const seen1 = await reported("/first");
      const site1 = await tab(a.id, "/first");
      const p = await site1.probe();
      check("a site gets the phone's screen and shows its phone layout", isPhone(p, 412, 915, 2.625) && p.menu === "block" && p.mobile === true, p);
      check("from the page's first script on", seen1.first === "Linux armv81 412 412 2.625 5 true", seen1);
      check("the site is asked with the phone's user-agent", agents.some((x) => x.includes("Android 14") && x.includes("Mobile Safari")), agents);
      const start = await (await tab(a.id, "start_page.html")).probe();
      check("the start page too", isPhone(start, 412, 915, 2.625), start);
      await openTab(site1.cdp, `${site}/second`);
      const seen2 = await reported("/second");
      const second = await (await tab(a.id, "/second")).probe();
      check("and a tab opened later", isPhone(second, 412, 915, 2.625) && second.menu === "block", second);

      const { windowId, bounds } = await site1.cdp.send<{ windowId: number; bounds: { width: number; height: number } }>("Browser.getWindowForTarget", { targetId: site1.targetId });
      check("… from its first script on", seen2.first === "Linux armv81 412 412 2.625 5 true", seen2);

      check("the window is narrow and tall, like a phone", bounds.width < 700 && bounds.height > bounds.width, bounds);
      await site1.cdp.send("Browser.setWindowBounds", { windowId, bounds: { width: bounds.width + 200, height: bounds.height } });
      await wait(3000);
      const wide = await (await tab(a.id, "/second")).probe();
      check("a wider window doesn't change the phone's width", wide.w === 412 && wide.sw === 412, wide);

      // Puppeteer's own mouse clicks must be answered
      const at = await tab(a.id, "/second");
      await at.send("Page.bringToFront");
      for (const type of ["mousePressed", "mouseReleased"]) {
        await at.send("Input.dispatchMouseEvent", { type, x: 60, y: 45, button: "left", clickCount: 1 }, 10_000);
      }
      const clicked = await until(() => at.evaluate<string>("seen.join(' ')"), (s) => s.includes("click"), 10_000);
      check("automation can click", clicked.includes("click"), clicked);
      const flow = await runFlow(
        site1.cdp,
        [
          { type: "goto", url: `${site}/flow` },
          { type: "click", selector: "#go" },
          { type: "extract", selector: "#out", saveAs: "events" },
        ],
        { vars: {}, screenshotDir: userData, label: "phone", isCancelled: () => false },
      );
      check("a flow taps", JSON.stringify(flow).includes("pointerdown:touch touchstart click"), flow);
      await close(a.id);
      reports.clear();
    }

    if (part("ios")) {
      console.log("iOS profile (DiceCore)");
      const i = profile("e2ephoneios000001", "ios");
      await launcher.launchProfile(i); // opened by hand: no automation
      const seen = await reported("/first");
      const it = await tab(i.id, "/first");
      const ip = await it.probe();
      check("a site gets an iPhone's screen and shows its phone layout", isPhone(ip, 393, 852, 3) && ip.menu === "block" && ip.platform === "iPhone", ip);
      check("from the page's first script on", seen.first === "iPhone 393 393 3 5 true", seen);
      // opened by hand: the phone sits in the middle of an ordinary window, under a bar (phoneFrame.ts)
      const { targetInfos } = await it.cdp.send<{ targetInfos: { type: string; url: string }[] }>("Target.getTargets");
      check("the phone frame is open", targetInfos.some((t) => t.url.startsWith("devtools://")), targetInfos.map((t) => `${t.type} ${t.url.slice(0, 60)}`));
      const { bounds: ib } = await it.cdp.send<{ bounds: { width: number } }>("Browser.getWindowForTarget", { targetId: it.targetId });
      check("in a window wider than the phone, at its full height", ib.width >= 700 && ip.w === 393 && ip.h === 733, { window: ib.width, page: [ip.w, ip.h] });
      // Chrome's New Tab page is made for a computer: in the frame it's laid out to fit, not cut off at the side
      const { targetId: ntp } = await it.cdp.send<{ targetId: string }>("Target.createTarget", { url: "chrome://newtab/" });
      const { sessionId: ns } = await it.cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId: ntp, flatten: true });
      const fits = await until(
        async () =>
          (await it.cdp.send<{ result?: { value?: number[] } }>("Runtime.evaluate", { expression: "[innerWidth, document.documentElement.scrollWidth, document.readyState === 'complete' ? 1 : 0]", returnByValue: true }, 10_000, ns)).result?.value ?? [],
        (v) => v[2] === 1 && v[0] === 393 && v[1] <= 393,
        10_000,
      );
      check("the New Tab page fits the phone", fits[0] === 393 && fits[1] <= 393, fits);
      // …and a site typed there is a phone's again
      await it.cdp.send("Page.navigate", { url: `${site}/first?from-new-tab` }, 30_000, ns);
      const after = await until(
        async () => JSON.parse((await it.cdp.send<{ result?: { value?: string } }>("Runtime.evaluate", { expression: PROBE, returnByValue: true }, 10_000, ns)).result?.value ?? "{}") as Probe,
        (p) => !!p.url?.includes("from-new-tab") && p.ready === "complete" && p.menu === "block",
        15_000,
      );
      check("a site opened from the New Tab page gets the phone layout", isPhone(after, 393, 852, 3) && after.menu === "block", after);
      await it.cdp.send("Target.closeTarget", { targetId: ntp }).catch(() => undefined);
      // (a DevTools mouse event doesn't reach a window in the background on macOS)
      if (process.platform !== "darwin") {
        await it.send("Page.bringToFront");
        for (const type of ["mousePressed", "mouseReleased"]) {
          // (Chrome doesn't answer these when it turns them into touches; they still arrive)
          await it.send("Input.dispatchMouseEvent", { type, x: 60, y: 45, button: "left", clickCount: 1 }, 1500).catch(() => undefined);
        }
        const tapped = await until(() => it.evaluate<string>("seen.join(' ')"), (s) => s.includes("touchstart"), 10_000);
        check("a mouse click is a tap", tapped.includes("pointerdown:touch") && tapped.includes("touchstart"), tapped);
      }
      await close(i.id);

      const h = profile("e2ephoneheadless1", "android");
      await launcher.launchProfile(h, { automation: true, headless: true });
      const hp = await (await tab(h.id, "/first")).probe();
      check("without a window too", isPhone(hp, 412, 915, 2.625) && hp.menu === "block", hp);
      await close(h.id);
    }

    if (part("firefox")) {
      console.log("Android profile (DiceFox)");
      const f = profile("e2ephonefirefox01", "android", "firefox", UA.firefox);
      const opened = await launcher.launchProfile(f, { automation: true }).catch((err: Error) => err);
      if (opened instanceof Error && /not (installed|found)|install/i.test(opened.message)) console.log(`  skipped: ${opened.message}`);
      else if (opened instanceof Error) throw opened;
      else {
        const ws = new WebSocket(opened.automation!.wsEndpoint);
        await new Promise((res, rej) => {
          ws.onopen = res;
          ws.onerror = () => rej(new Error("BiDi connection failed"));
        });
        let n = 0;
        const waiting = new Map<number, (v: Record<string, unknown>) => void>();
        ws.onmessage = (m) => {
          const msg = JSON.parse(String(m.data)) as { id?: number; result?: Record<string, unknown> };
          if (msg.id) waiting.get(msg.id)?.(msg.result ?? {});
        };
        const call = (method: string, params: Record<string, unknown>) =>
          new Promise<Record<string, unknown>>((res) => {
            waiting.set(++n, res);
            ws.send(JSON.stringify({ id: n, method, params }));
          });
        await call("session.new", { capabilities: {} });
        const contexts = async () => ((await call("browsingContext.getTree", {})).contexts ?? []) as { context: string; url: string }[];
        const shown = (await until(contexts, (c) => c.some((x) => x.url.includes("/first")))).find((x) => x.url.includes("/first"));
        const read = async () => {
          const r = (await call("script.evaluate", { expression: PROBE, target: { context: shown!.context }, awaitPromise: false })) as { result?: { value?: string } };
          return JSON.parse(r.result?.value ?? "{}") as Probe;
        };
        const fp = await until(read, (x) => x.ready === "complete" && x.w > 0);
        check("a site shows its phone layout, with touch", fp.w <= 600 && fp.h > fp.w && fp.menu === "block" && fp.coarse && fp.events && fp.touch === 5, fp);
        ws.close();
        await close(f.id);
      }
    }
  } catch (err) {
    failed++;
    console.log(`  ✗ ${(err as Error).message}`);
    for (const line of trace.slice(-40)) console.log(`      · ${line}`);
  } finally {
    for (const id of launcher.runningIds()) await launcher.stopProfile(id).catch(() => undefined);
    await until(() => launcher.runningIds().length, (left) => !left, 15_000);
    server.close();
    try {
      fs.rmSync(userData, { recursive: true, force: true });
    } catch {
      /* Windows may still hold a file for a moment */
    }
    console.log(failed ? `\n${failed} check(s) failed` : "\nAll phone checks passed");
    app.exit(failed ? 1 : 0);
  }
});
