// Responsive check: opens every public page in headless Chrome at phone, tablet, laptop and TV sizes
// (and with the mobile menu open) and fails if a page is wider than the screen — then a phone
// zooms the page out or cuts text off on the right.
//
//   pnpm test:responsive                      # against http://localhost:3000 (pnpm start / pnpm dev)
//   BASE_URL=https://dicelogin.com pnpm test:responsive
//   CHROME_PATH=/path/to/chrome               # if Chrome isn't found
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const SIZES = [
  { name: "phone 360", width: 360, height: 740, mobile: true },
  { name: "phone 390", width: 390, height: 844, mobile: true },
  { name: "tablet 768", width: 768, height: 1024, mobile: true },
  { name: "tablet 1024", width: 1024, height: 768, mobile: true },
  { name: "laptop 1366", width: 1366, height: 768, mobile: false },
  { name: "TV 3840", width: 3840, height: 2160, mobile: false },
];
const EXTRA = ["/login", "/signup", "/forgot-password"];

const chromePath = () => {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const c = {
    win32: [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    ],
    darwin: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
    linux: ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"],
  }[process.platform] ?? [];
  const found = c.find((p) => fs.existsSync(p));
  if (!found) throw new Error("Chrome not found — set CHROME_PATH");
  return found;
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** every public page: the sitemap plus the sign-in pages */
const pageList = async () => {
  const xml = await fetch(`${BASE}/sitemap.xml`).then((r) => (r.ok ? r.text() : "")).catch(() => "");
  const fromMap = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  // no sitemap (e.g. no backend in CI): the main pages
  if (!fromMap.length) fromMap.push("/", "/about", "/blog", "/changelog", "/check", "/contact", "/docs", "/docs/getting-started", "/docs/api", "/download", "/features", "/pricing", "/privacy", "/report-abuse", "/use-cases");
  return [...new Set([...fromMap, ...EXTRA])].sort();
};

// The page is too wide if the document is wider than the screen; then list what sticks out
// (outermost elements only, not inside something that scrolls or clips on its own).
const MEASURE = `(() => {
  const W = document.documentElement.clientWidth;
  const docW = Math.max(document.documentElement.scrollWidth, innerWidth);
  if (docW <= W + 1) return { W, docW, out: [] };
  const contained = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return true; } return false; };
  const out = []; const seen = new Set();
  for (const el of document.body.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.right <= W + 1 || contained(el)) continue;
    seen.add(el);
    if (seen.has(el.parentElement)) continue;
    const cls = (typeof el.className === 'string' ? el.className : '').split(/\\s+/).slice(0, 5).join('.');
    const txt = (el.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 40);
    out.push(el.tagName.toLowerCase() + (cls ? '.' + cls : '') + (txt ? ' «' + txt + '»' : '') + ' → ' + Math.round(r.right) + 'px');
    if (out.length >= 4) break;
  }
  return { W, docW, out };
})()`;

const OPEN_MENU = `(() => { const b = [...document.querySelectorAll('button')].find((b) => /open menu/i.test(b.getAttribute('aria-label') || '') && b.getBoundingClientRect().width > 0); if (!b) return false; b.click(); return true; })()`;

const main = async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "dl-responsive-"));
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn(chromePath(), [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--no-sandbox", "about:blank",
  ], { stdio: "ignore" });
  try {
    let ready = false;
    for (let i = 0; i < 60 && !ready; i++) {
      await wait(250);
      ready = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.ok).catch(() => false);
    }
    if (!ready) throw new Error("Chrome didn't start");
    const target = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" }).then((r) => r.json());
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
    let seq = 0;
    const pending = new Map();
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(e.data);
      const p = m.id && pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.error) p.rej(new Error(m.error.message));
      else p.res(m.result);
    });
    const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
    const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result.value;
    const load = async (url) => {
      await send("Page.navigate", { url });
      for (let i = 0; i < 40; i++) { await wait(250); if ((await evaluate("document.readyState").catch(() => "")) === "complete") break; }
      await wait(500);
    };
    const resize = async (s) => {
      await send("Emulation.setDeviceMetricsOverride", { width: s.width, height: s.height, deviceScaleFactor: 1, mobile: s.mobile });
      await send("Emulation.setTouchEmulationEnabled", { enabled: s.mobile });
      await wait(300);
    };
    await send("Page.enable");
    await send("Runtime.enable");

    const pages = await pageList();
    const problems = [];
    for (const p of pages) {
      const url = BASE + p;
      await resize(SIZES[0]);
      await load(url);
      for (const s of SIZES) {
        await resize(s);
        const m = await evaluate(MEASURE);
        if (m.docW > m.W + 1) problems.push(`${p} @ ${s.name}: page is ${m.docW}px on a ${m.W}px screen\n      ${m.out.join("\n      ")}`);
        if (s.mobile && s.width < 1024 && (await evaluate(OPEN_MENU))) {
          await wait(400);
          const mm = await evaluate(MEASURE);
          if (mm.docW > mm.W + 1) problems.push(`${p} @ ${s.name} (menu open): page is ${mm.docW}px on a ${mm.W}px screen\n      ${mm.out.join("\n      ")}`);
          await load(url);
          await resize(s);
        }
      }
      process.stdout.write(".");
    }
    ws.close();
    console.log(`\n${pages.length} pages × ${SIZES.length} sizes checked`);
    if (problems.length) {
      console.error(`\n✗ ${problems.length} too wide for the screen:\n  ${problems.join("\n  ")}`);
      console.error("\nUsually a grid or flex child needs min-w-0, or a table/code block needs overflow-x-auto.");
      process.exitCode = 1;
    } else console.log("✓ Every page fits every screen");
  } finally {
    chrome.kill();
    await wait(300);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
