// Android and iOS profiles (DiceCore): pages are laid out for a phone's screen, and the window is shaped like one.
// The page keeps the phone's width whatever the window's size is; it's only drawn larger or smaller to fill
// the window (Chrome's window can't be narrower than about 500 px, a phone is about 400).
import type { CdpPipe } from "./cdpPipe";

export type PhoneScreen = { width: number; height: number; dpr: number };
type Size = { width: number; height: number };
export type Rect = Size & { left: number; top: number };

export type PhoneOptions = {
  headless?: boolean;
  /** clicks become taps — not for automation: Chrome then doesn't answer Puppeteer's own mouse clicks */
  mouseAsTouch?: boolean;
  /** the page sits in the middle of an ordinary window (phoneFrame.ts sizes it): the window isn't shaped */
  frame?: boolean;
  /** the usable part of the display a window is on */
  workArea?: (window: Rect) => Rect;
};

/** What a phone's browser leaves for the page: the screen without the status and address bars */
const PAGE_SHARE = 0.86;
/** Chrome doesn't make its windows narrower than this */
const MIN_CONTENT_WIDTH = 500;

/** The page area a window should get for this phone, no taller than `maxHeight` */
export const phoneWindow = (screen: PhoneScreen, maxHeight = Infinity): Size => {
  const width = Math.max(MIN_CONTENT_WIDTH, screen.width);
  return { width, height: Math.floor(Math.min(maxHeight, (screen.height * PAGE_SHARE * width) / screen.width)) };
};

/** The page's size in phone pixels and how much larger it's drawn, for the page area a window has */
export const fitPhone = (screen: PhoneScreen, content: Size) => {
  // a wide window would show only the top of the page, very large: at least 60% of the screen's height stays visible
  const scale = Math.max(0.25, Math.min(content.width / screen.width, content.height / (screen.height * 0.6)));
  return { width: screen.width, height: Math.max(200, Math.min(screen.height, Math.round(content.height / scale))), scale };
};

const metrics = (screen: PhoneScreen, fit: { width: number; height: number; scale: number }, window: boolean) => ({
  width: fit.width,
  height: fit.height,
  deviceScaleFactor: screen.dpr,
  mobile: true,
  screenWidth: screen.width,
  screenHeight: screen.height,
  screenOrientation: { type: "portraitPrimary", angle: 0 },
  // the view itself stays as large as the window, the page is drawn to fill it
  ...(window ? { scale: fit.scale, dontSetVisibleSize: true } : {}),
});

/** Chrome's own pages (New Tab…) are made for a computer: in a phone's mode they'd be cut off at the side */
const chromePage = (url: string | undefined) => /^chrome:/i.test(url ?? "");

/** an ordinary window around a phone in the middle */
const FRAME_WINDOW_WIDTH = 900;
/** a window's title bar, tab strip, toolbar and bookmarks bar */
const FRAME_WINDOW_TOP = 160;

/** a slow computer may take a while to answer; without these settings the profile isn't a phone */
const WAIT_MS = 30_000;

type Bounds = Rect & { windowState?: string };

export type PhoneView = {
  /** set a tab up as a phone; resolves once that's on its way (a paused tab answers later: `done`) */
  apply: (sessionId: string, targetId: string | undefined, url?: string) => Promise<{ done: Promise<unknown> }>;
  /** a tab went to another address (a Chrome page such as the New Tab page is laid out differently) */
  navigated: (targetId: string, url: string) => void;
  forget: (sessionId: string) => void;
};

/** Shapes the window (measured on a tab that's already open) and follows its size from then on */
export const startPhoneView = async (cdp: CdpPipe, screen: PhoneScreen, firstTab: string | undefined, opts: PhoneOptions = {}): Promise<PhoneView> => {
  // the window's frame, tab strip and toolbar
  let frame: Size = { width: 16, height: 95 };
  let content = phoneWindow(screen);
  const tabs = new Map<string, { targetId?: string; key: string; chrome?: boolean }>();

  const windowOf = (targetId: string) => cdp.send<{ windowId: number; bounds: Bounds }>("Browser.getWindowForTarget", { targetId }, WAIT_MS);
  const contentOf = async (targetId: string | undefined): Promise<Size> => {
    if (!targetId) return content;
    const { bounds } = await windowOf(targetId);
    if (bounds.windowState === "minimized" || !(bounds.width > frame.width) || !(bounds.height > frame.height)) return content;
    return { width: bounds.width - frame.width, height: bounds.height - frame.height };
  };

  const measure = async (targetId: string) => {
    const { sessionId } = await cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true }, WAIT_MS);
    try {
      for (let i = 0; i < 20; i++) {
        const r = await cdp.send<{ result?: { value?: number[] } }>(
          "Runtime.evaluate",
          { expression: "[outerWidth - innerWidth, outerHeight - innerHeight, innerWidth]", returnByValue: true },
          WAIT_MS,
          sessionId,
        );
        const [w, h, inner] = r.result?.value ?? [];
        if (inner > 0 && w >= 0 && w < 100 && h > 0 && h < 400) {
          frame = { width: w, height: h };
          return;
        }
        await new Promise((res) => setTimeout(res, 100));
      }
    } finally {
      await cdp.send("Target.detachFromTarget", { sessionId }, 5000).catch(() => undefined);
    }
  };

  if (!opts.headless && !opts.frame && firstTab) {
    try {
      const { windowId, bounds } = await windowOf(firstTab);
      if (bounds.windowState && bounds.windowState !== "normal") {
        await cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal" } }, WAIT_MS);
      }
      await measure(firstTab).catch(() => undefined); // (the usual frame then)
      const area = opts.workArea?.(bounds);
      const want = phoneWindow(screen, area ? area.height - frame.height : undefined);
      const size = { width: want.width + frame.width, height: want.height + frame.height };
      const inside = (at: number, length: number, start: number, room: number) => Math.round(Math.max(start, Math.min(at, start + room - length)));
      await cdp.send(
        "Browser.setWindowBounds",
        {
          windowId,
          bounds: {
            ...size,
            ...(area
              ? { left: inside(bounds.left, size.width, area.left, area.width), top: inside(bounds.top, size.height, area.top, area.height) }
              : {}),
          },
        },
        WAIT_MS,
      );
      content = want;
      content = await contentOf(firstTab);
    } catch {
      /* the page still gets the phone's size, in the window as it is */
    }
  }

  // the window gets room around the phone and the phone's full height (a window left small, also by an earlier
  // phone window — Chrome remembers its size — would show only part of the phone)
  if (!opts.headless && opts.frame && firstTab) {
    try {
      const { windowId, bounds } = await windowOf(firstTab);
      const area = opts.workArea?.(bounds);
      // the phone's page, the frame's bar and gaps (phoneFrame.ts), and the window's tab strip, toolbar and bookmarks
      const want = { width: FRAME_WINDOW_WIDTH, height: Math.round(screen.height * PAGE_SHARE) + 60 + FRAME_WINDOW_TOP };
      if (bounds.windowState === "normal" && (bounds.width < want.width || bounds.height < want.height)) {
        const width = Math.min(Math.max(bounds.width, want.width), area?.width ?? Infinity);
        const height = Math.min(Math.max(bounds.height, want.height), area?.height ?? Infinity);
        const inside = (at: number, length: number, start: number, room: number) => Math.round(Math.max(start, Math.min(at, start + room - length)));
        await cdp.send(
          "Browser.setWindowBounds",
          {
            windowId,
            bounds: { width, height, ...(area ? { left: inside(bounds.left, width, area.left, area.width), top: inside(bounds.top, height, area.top, area.height) } : {}) },
          },
          WAIT_MS,
        );
      }
    } catch {
      /* the window stays as it is */
    }
  }

  const setMetrics = async (sessionId: string, size: Size, chrome = false) => {
    if (opts.frame) {
      // the size the frame gives the page (phoneFrame.ts), from the page's first script on: the frame comes a moment later
      const fit = { width: screen.width, height: Math.round(screen.height * PAGE_SHARE), scale: 1 };
      await cdp.send("Emulation.setDeviceMetricsOverride", { ...metrics(screen, fit, false), mobile: !chrome }, WAIT_MS, sessionId);
      return;
    }
    const fit = opts.headless ? { width: screen.width, height: Math.round(screen.height * PAGE_SHARE), scale: 1 } : fitPhone(screen, size);
    await cdp.send("Emulation.setDeviceMetricsOverride", metrics(screen, fit, !opts.headless), WAIT_MS, sessionId);
  };

  const apply = async (sessionId: string, targetId: string | undefined, url?: string) => {
    const size = opts.headless || opts.frame ? content : await contentOf(targetId).catch(() => content);
    const chrome = !!opts.frame && chromePage(url);
    tabs.set(sessionId, { targetId, key: `${size.width}x${size.height}`, chrome });
    const done = [setMetrics(sessionId, size, chrome)];
    if (opts.mouseAsTouch) {
      done.push(cdp.send<void>("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" }, WAIT_MS, sessionId));
    }
    return { done: Promise.all(done) };
  };

  // Chrome doesn't say when its window is resized or a tab moves to another window
  if (!opts.headless && !opts.frame) {
    const follow = async () => {
      for (const [sessionId, tab] of [...tabs]) {
        if (!tab.targetId) continue;
        try {
          const size = await contentOf(tab.targetId);
          const key = `${size.width}x${size.height}`;
          if (key === tab.key || !tabs.has(sessionId)) continue;
          tab.key = key;
          await setMetrics(sessionId, size);
        } catch {
          /* the tab is closing */
        }
      }
      if (!cdp.isClosed) setTimeout(() => void follow(), 1000).unref();
    };
    setTimeout(() => void follow(), 1000).unref();
  }

  const navigated = (targetId: string, url: string) => {
    if (!opts.frame) return;
    for (const [sessionId, tab] of tabs) {
      if (tab.targetId !== targetId || tab.chrome === chromePage(url)) continue;
      tab.chrome = chromePage(url);
      void setMetrics(sessionId, content, tab.chrome).catch(() => undefined);
    }
  };

  return { apply, navigated, forget: (sessionId) => void tabs.delete(sessionId) };
};
