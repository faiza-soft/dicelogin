// Many open DiceCore profiles at once:
//  - arrange: their windows side by side (grid) or stacked (cascade) on one screen
//  - synchronizer: what you do in one window (the main one) — clicks, scrolling, typing, keys, and the
//    addresses you go to — is done in the others too
// Everything goes over each profile's own DevTools pipe. The listening script runs in an isolated world
// (the page's own scripts can't see it) and is read by polling, so no Runtime.enable and no bindings.
import type { CdpPipe } from "./cdpPipe";
import { isPhoneFrame } from "./geo";

export type SyncWindow = { id: string; cdp: CdpPipe };

type PageTarget = { targetId: string; type: string; url: string };

const pagesOf = async (cdp: CdpPipe) => {
  const { targetInfos } = await cdp.send<{ targetInfos: PageTarget[] }>("Target.getTargets", {}, 5000);
  return targetInfos.filter((t) => t.type === "page" && !isPhoneFrame(t.url));
};

// ─── arrange ─────────────────────────────────────────────────

export type Area = { x: number; y: number; width: number; height: number };
export type Bounds = { left: number; top: number; width: number; height: number };

/** Where each of n windows goes in the area */
export const layoutBounds = (n: number, area: Area, layout: "grid" | "cascade"): Bounds[] => {
  if (n <= 0) return [];
  if (layout === "cascade") {
    const step = 32;
    const width = Math.max(500, Math.round(area.width * 0.7) - step);
    const height = Math.max(400, Math.round(area.height * 0.8) - step);
    const room = Math.max(1, Math.floor(Math.min(area.width - width, area.height - height) / step) + 1);
    return Array.from({ length: n }, (_, i) => ({
      left: area.x + (i % room) * step,
      top: area.y + (i % room) * step,
      width,
      height,
    }));
  }
  const cols = Math.ceil(Math.sqrt(n * (area.width / area.height) / 1.6)) || 1;
  const columns = Math.min(n, Math.max(1, cols));
  const rows = Math.ceil(n / columns);
  const w = Math.floor(area.width / columns);
  const h = Math.floor(area.height / rows);
  return Array.from({ length: n }, (_, i) => ({
    left: area.x + (i % columns) * w,
    top: area.y + Math.floor(i / columns) * h,
    width: w,
    height: h,
  }));
};

const windowIdOf = async (cdp: CdpPipe) => {
  const page = (await pagesOf(cdp))[0];
  if (!page) throw new Error("No window");
  const { windowId } = await cdp.send<{ windowId: number }>("Browser.getWindowForTarget", { targetId: page.targetId }, 5000);
  return windowId;
};

/** Put the windows in place; returns how many moved */
export const arrangeWindows = async (windows: SyncWindow[], area: Area, layout: "grid" | "cascade") => {
  const spots = layoutBounds(windows.length, area, layout);
  let moved = 0;
  await Promise.all(
    windows.map(async (w, i) => {
      try {
        const windowId = await windowIdOf(w.cdp);
        // a maximized or minimized window can't be moved: make it normal first
        await w.cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal" } }, 5000);
        await w.cdp.send("Browser.setWindowBounds", { windowId, bounds: spots[i] }, 5000);
        moved++;
      } catch {
        /* closed meanwhile */
      }
    }),
  );
  return moved;
};

// ─── synchronizer ────────────────────────────────────────────

const WORLD = "dicelogin-sync";

/** Runs in the main window's pages (isolated world): notes trusted input until it's read */
export const LISTENER = `(() => {
  if (window.__dlq) return true;
  const q = (window.__dlq = []);
  const mods = (e) => (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.metaKey ? 4 : 0) | (e.shiftKey ? 8 : 0);
  const size = () => [innerWidth, innerHeight];
  let lastMove = 0;
  const on = (type, fn) => addEventListener(type, (e) => { if (e.isTrusted) fn(e); }, { capture: true, passive: true });
  for (const type of ["mousedown", "mouseup"]) on(type, (e) => q.push({ k: type, x: e.clientX, y: e.clientY, b: e.button, c: e.detail || 1, m: mods(e), s: size() }));
  on("mousemove", (e) => { const t = performance.now(); if (t - lastMove < 40) return; lastMove = t; q.push({ k: "mousemove", x: e.clientX, y: e.clientY, bs: e.buttons, m: mods(e), s: size() }); });
  on("wheel", (e) => q.push({ k: "wheel", x: e.clientX, y: e.clientY, dx: e.deltaX, dy: e.deltaY, m: mods(e), s: size() }));
  for (const type of ["keydown", "keyup"]) on(type, (e) => q.push({ k: type, key: e.key, code: e.code, kc: e.keyCode, m: mods(e), loc: e.location }));
  return true;
})()`;

const READ = `(() => { const q = window.__dlq || []; const out = q.splice(0, q.length); return JSON.stringify({ e: out, href: location.href, v: document.visibilityState }); })()`;

export type SyncEvent =
  | { k: "mousedown" | "mouseup"; x: number; y: number; b: number; c: number; m: number; s: [number, number] }
  | { k: "mousemove"; x: number; y: number; bs: number; m: number; s: [number, number] }
  | { k: "wheel"; x: number; y: number; dx: number; dy: number; m: number; s: [number, number] }
  | { k: "keydown" | "keyup"; key: string; code: string; kc: number; m: number; loc: number };

const BUTTON = ["left", "middle", "right", "back", "forward"];

/** One noted event → the Input.* command that does the same in a window of the given size */
export const replayCommand = (e: SyncEvent, size: [number, number]): { method: string; params: Record<string, unknown> } | null => {
  if ("key" in e) {
    const printable = e.key.length === 1 && !(e.m & 2) && !(e.m & 4);
    return {
      method: "Input.dispatchKeyEvent",
      params: {
        type: e.k === "keyup" ? "keyUp" : printable ? "keyDown" : "rawKeyDown",
        key: e.key,
        code: e.code,
        windowsVirtualKeyCode: e.kc,
        nativeVirtualKeyCode: e.kc,
        modifiers: e.m,
        location: e.loc,
        ...(printable && e.k === "keydown" ? { text: e.key, unmodifiedText: e.key } : {}),
      },
    };
  }
  if (!("x" in e)) return null;
  const x = Math.round((e.x / Math.max(1, e.s[0])) * size[0]);
  const y = Math.round((e.y / Math.max(1, e.s[1])) * size[1]);
  if (e.k === "wheel") return { method: "Input.dispatchMouseEvent", params: { type: "mouseWheel", x, y, deltaX: e.dx, deltaY: e.dy, modifiers: e.m } };
  if (e.k === "mousemove") {
    return { method: "Input.dispatchMouseEvent", params: { type: "mouseMoved", x, y, modifiers: e.m, buttons: e.bs, button: e.bs & 1 ? "left" : "none" } };
  }
  if (!("b" in e)) return null;
  return {
    method: "Input.dispatchMouseEvent",
    params: { type: e.k === "mousedown" ? "mousePressed" : "mouseReleased", x, y, button: BUTTON[e.b] ?? "left", clickCount: e.c, modifiers: e.m },
  };
};

type Attached = { targetId: string; sessionId: string; contextId?: number; size?: [number, number]; sizeAt?: number };

/** A flattened session to a page, kept per target */
const attach = async (cdp: CdpPipe, targetId: string): Promise<Attached> => {
  const { sessionId } = await cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true }, 5000);
  return { targetId, sessionId };
};

const viewport = async (cdp: CdpPipe, a: Attached): Promise<[number, number]> => {
  if (a.size && Date.now() - (a.sizeAt ?? 0) < 2000) return a.size;
  const m = await cdp.send<{ cssLayoutViewport: { clientWidth: number; clientHeight: number } }>("Page.getLayoutMetrics", {}, 3000, a.sessionId);
  a.size = [m.cssLayoutViewport.clientWidth, m.cssLayoutViewport.clientHeight];
  a.sizeAt = Date.now();
  return a.size;
};

export type Synchronizer = { stop: () => Promise<void>; readonly running: boolean };

/**
 * Start repeating the main window's input in the followers. Returns a handle to stop it; it also stops by
 * itself when the main window closes.
 */
export const startSync = (main: SyncWindow, followers: SyncWindow[], onStop: (why: string) => void): Synchronizer => {
  let alive = true;
  const mainPages = new Map<string, Attached>();
  const followerPages = new Map<string, Map<string, Attached>>(followers.map((f) => [f.id, new Map()]));
  let lastInputAt = 0;
  let lastHref = "";

  /** the follower's page in the same place (tab order) as the main page */
  const followerPage = async (f: SyncWindow, index: number) => {
    const pages = await pagesOf(f.cdp);
    const target = pages[Math.min(index, pages.length - 1)];
    if (!target) return null;
    const known = followerPages.get(f.id)!;
    let a = known.get(target.targetId);
    if (!a) {
      a = await attach(f.cdp, target.targetId);
      known.set(target.targetId, a);
    }
    return a;
  };

  const ensureListener = async (a: Attached) => {
    if (a.contextId !== undefined) return a.contextId;
    const { executionContextId } = await main.cdp.send<{ executionContextId: number }>(
      "Page.createIsolatedWorld",
      { frameId: a.targetId, worldName: WORLD, grantUniveralAccess: false },
      3000,
      a.sessionId,
    );
    await main.cdp.send("Runtime.evaluate", { expression: LISTENER, contextId: executionContextId }, 3000, a.sessionId);
    a.contextId = executionContextId;
    return executionContextId;
  };

  const tick = async () => {
    const pages = await pagesOf(main.cdp);
    for (const [i, p] of pages.entries()) {
      let a = mainPages.get(p.targetId);
      if (!a) {
        a = await attach(main.cdp, p.targetId);
        mainPages.set(p.targetId, a);
      }
      let raw: string | undefined;
      try {
        const contextId = await ensureListener(a);
        const r = await main.cdp.send<{ result?: { value?: string }; exceptionDetails?: unknown }>(
          "Runtime.evaluate",
          { expression: READ, contextId, returnByValue: true },
          3000,
          a.sessionId,
        );
        if (r.exceptionDetails || !r.result?.value) throw new Error("gone");
        raw = r.result.value;
      } catch {
        a.contextId = undefined; // a new document: listen again next time
        continue;
      }
      const { e: events, href, v } = JSON.parse(raw) as { e: SyncEvent[]; href: string; v: string };
      // a background tab's address changes aren't followed; but input only reaches a page the user is
      // using, even when the system calls the window hidden (macOS does when another window covers it)
      if (v !== "visible" && !events.length) continue;
      if (events.length) lastInputAt = Date.now();
      // a new address without input just before (typed in the address bar, back / forward): go there too
      const navigated = lastHref && href !== lastHref && Date.now() - lastInputAt > 1500 && /^https?:/i.test(href);
      lastHref = href;
      await Promise.all(
        followers.map(async (f) => {
          try {
            const fa = await followerPage(f, i);
            if (!fa) return;
            if (navigated) await f.cdp.send("Page.navigate", { url: href }, 5000, fa.sessionId);
            if (!events.length) return;
            const size = await viewport(f.cdp, fa);
            for (const ev of events) {
              const cmd = replayCommand(ev, size);
              if (cmd) await f.cdp.send(cmd.method, cmd.params, 3000, fa.sessionId);
            }
          } catch {
            followerPages.get(f.id)?.clear(); // a closed tab: find it again next time
          }
        }),
      );
    }
  };

  const loop = async () => {
    while (alive) {
      if (main.cdp.isClosed) {
        alive = false;
        onStop("The main window was closed.");
        break;
      }
      try {
        await tick();
      } catch {
        /* a tab opening or closing */
      }
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  void loop();

  return {
    get running() {
      return alive;
    },
    stop: async () => {
      alive = false;
      const detach = (cdp: CdpPipe, a: Attached) => cdp.send("Target.detachFromTarget", { sessionId: a.sessionId }, 3000).catch(() => undefined);
      await Promise.all([
        ...[...mainPages.values()].map((a) => detach(main.cdp, a)),
        ...followers.flatMap((f) => [...(followerPages.get(f.id)?.values() ?? [])].map((a) => detach(f.cdp, a))),
      ]);
    },
  };
};
