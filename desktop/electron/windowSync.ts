// Many open profiles at once (DiceCore and DiceFox):
//  - arrange: their windows side by side (grid) or stacked (cascade) on one screen
//  - synchronizer: what you do in one window (the main one) — clicks, scrolling, typing, keys, and the
//    addresses you go to — is done in the others too
// DiceCore goes over each profile's own DevTools pipe: the listening script runs in an isolated world (the page's
// own scripts can't see it) and is read by polling, so no Runtime.enable and no bindings. DiceFox goes over the
// socket of its dicelogin.cfg (firefoxControl.ts), which listens and replays from a script apart from the page's.
import type { CdpPipe } from "./cdpPipe";
import type { FirefoxControl } from "./firefoxControl";
import { isPhoneFrame } from "./geo";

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

// ─── synchronizer ────────────────────────────────────────────

const WORLD = "dicelogin-sync";

/** Runs in the main window's pages (isolated world): notes trusted input until it's read */
export const LISTENER = `(() => {
  window.__dlOff = false;
  if (window.__dlq) return true;
  const q = (window.__dlq = []);
  const mods = (e) => (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.metaKey ? 4 : 0) | (e.shiftKey ? 8 : 0);
  const size = () => [innerWidth, innerHeight];
  let lastMove = 0;
  const on = (type, fn) => addEventListener(type, (e) => { if (e.isTrusted && !window.__dlOff) fn(e); }, { capture: true, passive: true });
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

/** A tab's new input and address, read from the main window */
export type SyncBatch = { tab: number; events: SyncEvent[]; href: string; visible: boolean };

/** An open profile window the tools can move, listen to, or make do things */
export interface ToolWindow {
  readonly id: string;
  readonly engine: "chromium" | "firefox";
  closed(): boolean;
  setBounds(b: Bounds): Promise<void>;
  /** main window: start / stop noting input */
  listen(on: boolean): Promise<void>;
  /** main window: input noted since the last call, by tab */
  take(): Promise<SyncBatch[]>;
  /**
   * follower: do the same (and go to `url` first) in the tab it shows when `front` (the person is working in the
   * main window's front tab), otherwise in the tab at the same place. `href`: the main tab's address, for when
   * the front tab can't be told (a covered window on macOS) — tabs aren't listed in the same order everywhere
   */
  replay(tab: number, events: SyncEvent[], url?: string, front?: boolean | "covered", href?: string): Promise<void>;
}

// ─── DiceCore ────────────────────────────────────────────────

type Attached = { targetId: string; sessionId: string; contextId?: number; size?: [number, number]; sizeAt?: number; failedAt?: number };

/** A page that couldn't be read (an error page, one still loading) is tried again after this long, not every round */
const RETRY_MS = 3000;

/** A flattened session to a page, kept per target */
const attach = async (cdp: CdpPipe, targetId: string): Promise<Attached> => {
  const { sessionId } = await cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true }, 5000);
  return { targetId, sessionId };
};

export class ChromeWindow implements ToolWindow {
  readonly engine = "chromium" as const;
  private pages = new Map<string, Attached>();

  constructor(
    readonly id: string,
    readonly cdp: CdpPipe,
  ) {}

  closed() {
    return this.cdp.isClosed;
  }

  async setBounds(b: Bounds) {
    const page = (await pagesOf(this.cdp))[0];
    if (!page) throw new Error("No window");
    const { windowId } = await this.cdp.send<{ windowId: number }>("Browser.getWindowForTarget", { targetId: page.targetId }, 5000);
    // a maximized or minimized window can't be moved: make it normal first
    await this.cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal" } }, 5000);
    await this.cdp.send("Browser.setWindowBounds", { windowId, bounds: b }, 5000);
  }

  private async page(targetId: string) {
    let a = this.pages.get(targetId);
    if (!a) {
      a = await attach(this.cdp, targetId);
      this.pages.set(targetId, a);
    }
    return a;
  }

  private async ensureListener(a: Attached) {
    if (a.contextId !== undefined) return a.contextId;
    const { executionContextId } = await this.cdp.send<{ executionContextId: number }>(
      "Page.createIsolatedWorld",
      { frameId: a.targetId, worldName: WORLD, grantUniveralAccess: false },
      1500,
      a.sessionId,
    );
    await this.cdp.send("Runtime.evaluate", { expression: LISTENER, contextId: executionContextId }, 1500, a.sessionId);
    a.contextId = executionContextId;
    return executionContextId;
  }

  async listen(on: boolean) {
    if (on) {
      // every page listens before the synchronizer counts as started, so the first clicks aren't missed;
      // all at once, so a page that doesn't answer (an error page) doesn't hold up the others
      await Promise.all(
        (await pagesOf(this.cdp)).map(async (p) => {
          const a = await this.page(p.targetId).catch(() => undefined);
          if (a) await this.ensureListener(a).catch(() => void (a.failedAt = Date.now()));
        }),
      );
      return;
    }
    // stop: the pages stop noting, and the sessions are let go
    await Promise.all(
      [...this.pages.values()].map(async (a) => {
        if (a.contextId !== undefined) {
          await this.cdp
            .send("Runtime.evaluate", { expression: "window.__dlOff = true; (window.__dlq || []).length = 0", contextId: a.contextId }, 3000, a.sessionId)
            .catch(() => undefined);
        }
        await this.cdp.send("Target.detachFromTarget", { sessionId: a.sessionId }, 3000).catch(() => undefined);
      }),
    );
    this.pages.clear();
  }

  async take() {
    // every tab at once: one that doesn't answer mustn't hold up the tab the person works in
    const read = async (p: PageTarget, tab: number): Promise<SyncBatch | null> => {
      const a = await this.page(p.targetId).catch(() => undefined);
      if (!a || (a.contextId === undefined && a.failedAt && Date.now() - a.failedAt < RETRY_MS)) return null;
      try {
        const contextId = await this.ensureListener(a);
        const r = await this.cdp.send<{ result?: { value?: string }; exceptionDetails?: unknown }>(
          "Runtime.evaluate",
          { expression: READ, contextId, returnByValue: true },
          1500,
          a.sessionId,
        );
        if (r.exceptionDetails || !r.result?.value) throw new Error("gone");
        const { e, href, v } = JSON.parse(r.result.value) as { e: SyncEvent[]; href: string; v: string };
        a.failedAt = undefined;
        return { tab, events: e, href, visible: v === "visible" };
      } catch {
        a.contextId = undefined; // a new document: listen again
        a.failedAt = Date.now();
        return null;
      }
    };
    const pages = await pagesOf(this.cdp);
    return (await Promise.all(pages.map(read))).filter((b): b is SyncBatch => !!b);
  }

  private async viewport(a: Attached): Promise<[number, number]> {
    if (a.size && Date.now() - (a.sizeAt ?? 0) < 2000) return a.size;
    const m = await this.cdp.send<{ cssLayoutViewport: { clientWidth: number; clientHeight: number } }>("Page.getLayoutMetrics", {}, 3000, a.sessionId);
    a.size = [m.cssLayoutViewport.clientWidth, m.cssLayoutViewport.clientHeight];
    a.sizeAt = Date.now();
    return a.size;
  }

  private front: { index: number; at: number } | null = null;

  /** the tab the window shows (its page is "visible"); -1 when none is (minimized, or covered on macOS) */
  private async frontIndex(pages: PageTarget[]) {
    if (this.front && Date.now() - this.front.at < 500) return this.front.index;
    let index = -1;
    for (const [i, p] of pages.entries()) {
      const a = await this.page(p.targetId);
      const r = await this.cdp
        .send<{ result?: { value?: string } }>("Runtime.evaluate", { expression: "document.visibilityState", returnByValue: true }, 2000, a.sessionId)
        .catch(() => undefined);
      if (r?.result?.value === "visible") {
        index = i;
        break;
      }
    }
    this.front = { index, at: Date.now() };
    return index;
  }

  async replay(tab: number, events: SyncEvent[], url?: string, front?: boolean | "covered", href?: string) {
    const pages = await pagesOf(this.cdp);
    // the tab at the same address as the main one; else, when the person works in the main window's front tab
    // (or its window is covered, so that's a guess), the tab the follower shows; else the tab at the same place
    // (tabs aren't listed in the same order everywhere, and a follower may show another tab than the main one)
    let shown = href ? pages.findIndex((p) => p.url === href) : -1;
    if (shown < 0 && front) shown = await this.frontIndex(pages);
    const target = pages[shown >= 0 ? shown : Math.min(tab, pages.length - 1)];
    if (!target) return;
    const a = await this.page(target.targetId);
    try {
      if (url) await this.cdp.send("Page.navigate", { url }, 5000, a.sessionId);
      if (!events.length) return;
      const size = await this.viewport(a);
      for (const ev of events) {
        const cmd = replayCommand(ev, size);
        if (cmd) await this.cdp.send(cmd.method, cmd.params, 3000, a.sessionId);
      }
    } catch (err) {
      this.pages.delete(target.targetId); // a closed tab: find it again next time
      throw err;
    }
  }
}

// ─── DiceFox ─────────────────────────────────────────────────

export class FirefoxWindow implements ToolWindow {
  readonly engine = "firefox" as const;
  private queued = new Map<number, SyncEvent[]>();
  private unsubscribe: (() => void) | null = null;

  constructor(
    readonly id: string,
    readonly control: FirefoxControl,
    private readonly isOpen: () => boolean,
  ) {}

  closed() {
    return this.control.closed || !this.isOpen();
  }

  async setBounds(b: Bounds) {
    await this.control.request({ t: "bounds", ...b });
  }

  async listen(on: boolean) {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.queued.clear();
    if (on) {
      this.unsubscribe = this.control.onEvent((tab, e) => {
        const q = this.queued.get(tab) ?? [];
        if (q.length < 500) q.push(e as SyncEvent);
        this.queued.set(tab, q);
      });
    }
    await this.control.request({ t: "listen", on });
  }

  async take() {
    const { tabs = [] } = await this.control.request({ t: "tabs" });
    const out = tabs.map((t, tab) => ({ tab, events: this.queued.get(tab) ?? [], href: t.href, visible: t.v }));
    this.queued.clear();
    return out;
  }

  async replay(tab: number, events: SyncEvent[], url?: string, front?: boolean | "covered") {
    // DiceFox scales the places itself, to its own page size
    await this.control.request({ t: "replay", tab, e: events, ...(url ? { url } : {}), ...(front ? { front: true } : {}) });
  }
}

// ─── arrange ─────────────────────────────────────────────────

/** Put the windows in place; returns how many moved */
export const arrangeWindows = async (windows: ToolWindow[], area: Area, layout: "grid" | "cascade") => {
  const spots = layoutBounds(windows.length, area, layout);
  let moved = 0;
  await Promise.all(
    windows.map(async (w, i) => {
      try {
        await w.setBounds(spots[i]);
        moved++;
      } catch {
        /* closed meanwhile */
      }
    }),
  );
  return moved;
};

// ─── synchronizer ────────────────────────────────────────────

export type Synchronizer = {
  stop: () => Promise<void>;
  readonly running: boolean;
  /** settles once the main window's pages are listened to: input from then on is repeated */
  readonly ready: Promise<void>;
};

/**
 * Start repeating the main window's input in the followers. Returns a handle to stop it; it also stops by
 * itself when the main window closes.
 */
export const startSync = (main: ToolWindow, followers: ToolWindow[], onStop: (why: string) => void): Synchronizer => {
  let alive = true;
  let lastInputAt = 0;
  const lastHref = new Map<number, string>();
  /** the tab the person last worked in (macOS calls a covered window hidden, so "visible" isn't enough) */
  let activeTab = -1;
  const started = main.listen(true).catch(() => undefined);

  const tick = async () => {
    const batches = await main.take();
    // nothing shown: the window is covered (macOS) or minimized, so the tab worked in stands for the front one
    const covered = !batches.some((b) => b.visible);
    for (const b of batches) {
      const before = lastHref.get(b.tab);
      lastHref.set(b.tab, b.href);
      // input only reaches a page the person is using, even when the system calls the window hidden (macOS
      // does when another window covers it); a background tab's own address changes aren't followed
      if (b.events.length) {
        lastInputAt = Date.now();
        activeTab = b.tab;
      } else if (b.visible) activeTab = b.tab;
      const inUse = b.visible || b.tab === activeTab;
      if (!inUse) continue;
      // a new address without input just before (typed in the address bar, back / forward): go there too
      const navigated = !!before && b.href !== before && Date.now() - lastInputAt > 1500 && /^https?:/i.test(b.href);
      if (!navigated && !b.events.length) continue;
      await Promise.all(
        followers.map((f) => (f.closed() ? undefined : f.replay(b.tab, b.events, navigated ? b.href : undefined, b.visible || (covered ? "covered" : false), before ?? b.href).catch(() => undefined))),
      );
    }
  };

  const loop = async () => {
    await started;
    while (alive) {
      if (main.closed()) {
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
    ready: started,
    stop: async () => {
      alive = false;
      // (followers too: lets go of the DiceCore pages they were driven through)
      await Promise.all([main, ...followers].map((w) => w.listen(false).catch(() => undefined)));
    },
  };
};
