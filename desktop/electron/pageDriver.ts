// Drive a tab of an open profile for the MCP tools: list tabs, open a page, read it, click, type,
// take a screenshot. DiceCore talks DevTools (CDP), DiceFox WebDriver BiDi.
// Page scripts run in a separate world / sandbox, so the site's own scripts never see them,
// and clicks and keys are real input events (isTrusted), not element.click().

export type Tab = { index: number; url: string; title: string };
export type PageElement = { selector: string; role: string; text: string };
export type PageRead = { url: string; title: string; text: string; truncated: boolean; elements: PageElement[] };

export interface PageDriver {
  tabs(): Promise<Tab[]>;
  open(url: string, opts: { tab?: number; newTab?: boolean }): Promise<Tab>;
  read(tab: number | undefined, maxChars: number): Promise<PageRead>;
  click(tab: number | undefined, selector: string): Promise<void>;
  type(tab: number | undefined, selector: string | undefined, text: string, submit: boolean): Promise<void>;
  screenshot(tab: number | undefined): Promise<string>;
  close(): void;
}

export class DriverError extends Error {}

const WORLD = "dicelogin-mcp";
const LOAD_TIMEOUT = 30_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── page scripts (run in the isolated world: DOM shared, the site's JS not) ──────────────

/** Visible text, plus the things one can click or type in, each with a CSS selector */
export const READ_SCRIPT = (maxChars: number) => `(() => {
  const css = (el) => {
    if (el.id && /^[A-Za-z][\\w-]*$/.test(el.id) && document.querySelectorAll('#' + el.id).length === 1) return '#' + el.id;
    const parts = [];
    for (let e = el; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) {
      if (e.id && /^[A-Za-z][\\w-]*$/.test(e.id) && document.querySelectorAll('#' + e.id).length === 1) { parts.unshift('#' + e.id); break; }
      let n = 1;
      for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === e.tagName) n++;
      parts.unshift(e.tagName.toLowerCase() + ':nth-of-type(' + n + ')');
    }
    return parts.join(' > ');
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
  };
  const label = (el) => (el.getAttribute('aria-label') || el.innerText || el.value || el.placeholder || el.title || el.name || el.alt || '').replace(/\\s+/g, ' ').trim().slice(0, 80);
  const roleOf = (el) => {
    const t = el.tagName.toLowerCase();
    if (t === 'a') return 'link';
    if (t === 'input') return 'input:' + (el.type || 'text');
    return el.getAttribute('role') || t;
  };
  const els = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), textarea, select, [role=button], [role=link], [role=checkbox], [role=tab], [contenteditable=true]')]
    .filter(visible).slice(0, 150)
    .map((el) => ({ selector: css(el), role: roleOf(el), text: label(el) }));
  const all = (document.body ? document.body.innerText : '').replace(/\\n{3,}/g, '\\n\\n');
  return JSON.stringify({ url: location.href, title: document.title, text: all.slice(0, ${maxChars}), truncated: all.length > ${maxChars}, elements: els });
})()`;

/** Scroll the element into view and say where its middle is (CSS pixels in the viewport) */
export const LOCATE_SCRIPT = (selector: string) => `(() => {
  let el;
  try { el = document.querySelector(${JSON.stringify(selector)}); } catch { return JSON.stringify({ error: 'bad selector' }); }
  if (!el) return JSON.stringify({ error: 'not found' });
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return JSON.stringify({ error: 'not visible' });
  return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
})()`;

const located = (raw: unknown, selector: string) => {
  const r = JSON.parse(String(raw)) as { x?: number; y?: number; error?: string };
  if (r.error === "bad selector") throw new DriverError(`"${selector}" isn't a valid CSS selector.`);
  if (r.error === "not found") throw new DriverError(`Nothing on the page matches "${selector}". Read the page again to get current selectors.`);
  if (r.error) throw new DriverError(`"${selector}" is on the page but not visible.`);
  return { x: r.x!, y: r.y! };
};

export const checkUrl = (url: string) => {
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`);
  } catch {
    throw new DriverError(`"${url}" isn't a web address.`);
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new DriverError("Only http and https pages can be opened.");
  return u.href;
};

// ─── a JSON-over-WebSocket connection ────────────────────────────────────────

class Socket {
  private ws: WebSocket;
  private next = 0;
  private waiting = new Map<number, { resolve: (m: Record<string, unknown>) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }>();
  private ready: Promise<void>;

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = () => resolve();
      this.ws.onerror = () => reject(new DriverError("Could not connect to the browser. Is the profile still open?"));
    });
    this.ws.onmessage = (m) => {
      const msg = JSON.parse(String(m.data)) as Record<string, unknown>;
      const id = typeof msg.id === "number" ? msg.id : -1;
      const w = this.waiting.get(id);
      if (!w) return;
      this.waiting.delete(id);
      clearTimeout(w.timer);
      w.resolve(msg);
    };
    this.ws.onclose = () => {
      for (const w of this.waiting.values()) {
        clearTimeout(w.timer);
        w.reject(new DriverError("The browser closed the connection."));
      }
      this.waiting.clear();
    };
  }

  async call(payload: Record<string, unknown>, timeout = 20_000) {
    await this.ready;
    const id = ++this.next;
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new DriverError(`The browser didn't answer (${String(payload.method)}).`));
      }, timeout);
      this.waiting.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, ...payload }));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      /* already closed */
    }
  }
}

// ─── DiceCore (CDP) ──────────────────────────────────────────────────────────

type CdpTarget = { targetId: string; type: string; url: string; title: string };

export class CdpDriver implements PageDriver {
  private sock: Socket;
  private sessions = new Map<string, string>();

  constructor(wsEndpoint: string) {
    this.sock = new Socket(wsEndpoint);
  }

  private async send(method: string, params: Record<string, unknown> = {}, sessionId?: string, timeout?: number) {
    const msg = await this.sock.call(sessionId ? { method, params, sessionId } : { method, params }, timeout);
    if (msg.error) throw new DriverError((msg.error as { message?: string }).message ?? `${method} failed`);
    return (msg.result ?? {}) as Record<string, unknown>;
  }

  private async pages() {
    const { targetInfos } = (await this.send("Target.getTargets")) as { targetInfos: CdpTarget[] };
    // the browser's own pages (DevTools, the phone frame) aren't the user's tabs
    return targetInfos.filter((t) => t.type === "page" && !t.url.startsWith("devtools://"));
  }

  async tabs() {
    return (await this.pages()).map((t, index) => ({ index, url: t.url, title: t.title }));
  }

  private async target(tab: number | undefined) {
    const pages = await this.pages();
    if (!pages.length) throw new DriverError("The profile has no open tab. Use open_url with new_tab.");
    const t = pages[tab ?? 0];
    if (!t) throw new DriverError(`There's no tab ${tab}. The profile has ${pages.length} tab${pages.length === 1 ? "" : "s"} (0–${pages.length - 1}).`);
    return t;
  }

  private async session(targetId: string) {
    const known = this.sessions.get(targetId);
    if (known) return known;
    const { sessionId } = (await this.send("Target.attachToTarget", { targetId, flatten: true })) as { sessionId: string };
    this.sessions.set(targetId, sessionId);
    return sessionId;
  }

  /** Run a script in our own world of the tab's main frame; the script returns a string */
  private async evaluate(sessionId: string, expression: string) {
    const { frameTree } = (await this.send("Page.getFrameTree", {}, sessionId)) as { frameTree: { frame: { id: string } } };
    const { executionContextId } = (await this.send(
      "Page.createIsolatedWorld",
      { frameId: frameTree.frame.id, worldName: WORLD, grantUniveralAccess: false },
      sessionId,
    )) as { executionContextId: number };
    const r = (await this.send("Runtime.evaluate", { expression, contextId: executionContextId, returnByValue: true, awaitPromise: true }, sessionId)) as {
      result?: { value?: unknown };
      exceptionDetails?: { text?: string };
    };
    if (r.exceptionDetails) throw new DriverError(r.exceptionDetails.text ?? "The page script failed.");
    return r.result?.value;
  }

  private async waitLoaded(sessionId: string) {
    const until = Date.now() + LOAD_TIMEOUT;
    await sleep(300);
    while (Date.now() < until) {
      try {
        if ((await this.evaluate(sessionId, "document.readyState")) === "complete") return;
      } catch {
        /* the page is between documents */
      }
      await sleep(250);
    }
  }

  async open(url: string, opts: { tab?: number; newTab?: boolean }) {
    const href = checkUrl(url);
    let targetId: string;
    if (opts.newTab || !(await this.pages()).length) {
      ({ targetId } = (await this.send("Target.createTarget", { url: "about:blank" })) as { targetId: string });
    } else {
      targetId = (await this.target(opts.tab)).targetId;
    }
    const s = await this.session(targetId);
    const nav = (await this.send("Page.navigate", { url: href }, s, LOAD_TIMEOUT)) as { errorText?: string };
    if (nav.errorText) throw new DriverError(`The page didn't open: ${nav.errorText}`);
    await this.waitLoaded(s);
    const pages = await this.pages();
    const index = Math.max(0, pages.findIndex((p) => p.targetId === targetId));
    return { index, url: pages[index]?.url ?? href, title: pages[index]?.title ?? "" };
  }

  async read(tab: number | undefined, maxChars: number) {
    const s = await this.session((await this.target(tab)).targetId);
    return JSON.parse(String(await this.evaluate(s, READ_SCRIPT(maxChars)))) as PageRead;
  }

  private async front(tab: number | undefined) {
    const t = await this.target(tab);
    const s = await this.session(t.targetId);
    // input and screenshots go to the tab in front
    await this.send("Page.bringToFront", {}, s);
    return s;
  }

  async click(tab: number | undefined, selector: string) {
    const s = await this.front(tab);
    const { x, y } = located(await this.evaluate(s, LOCATE_SCRIPT(selector)), selector);
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }, s);
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 }, s);
    await sleep(40 + Math.random() * 60);
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 }, s);
  }

  async type(tab: number | undefined, selector: string | undefined, text: string, submit: boolean) {
    if (selector) await this.click(tab, selector);
    const s = await this.front(tab);
    if (text) await this.send("Input.insertText", { text }, s);
    if (submit) {
      const enter = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
      await this.send("Input.dispatchKeyEvent", { type: "keyDown", ...enter, text: "\r" }, s);
      await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...enter }, s);
    }
  }

  async screenshot(tab: number | undefined) {
    const s = await this.front(tab);
    const { data } = (await this.send("Page.captureScreenshot", { format: "png" }, s, 30_000)) as { data: string };
    return data;
  }

  close() {
    this.sock.close();
  }
}

// ─── DiceFox (WebDriver BiDi) ────────────────────────────────────────────────

type BidiContext = { context: string; url: string; children?: BidiContext[] };

export class BidiDriver implements PageDriver {
  private sock: Socket;
  private started: Promise<void>;

  constructor(wsEndpoint: string) {
    this.sock = new Socket(wsEndpoint);
    this.started = this.newSession();
    this.started.catch(() => undefined);
  }

  /** Firefox allows one session at a time, and one that just disconnected takes a moment to end */
  private async newSession() {
    for (let attempt = 0; ; attempt++) {
      try {
        await this.send("session.new", { capabilities: {} }, 45_000);
        return;
      } catch (err) {
        const busy = /session not created|maximum|active session/i.test((err as Error).message);
        if (busy && attempt < 8) {
          await sleep(500);
          continue;
        }
        throw new DriverError(
          busy ? `Another program is automating this DiceFox profile right now. Close it first. (${(err as Error).message})` : (err as Error).message,
        );
      }
    }
  }

  private async send(method: string, params: Record<string, unknown> = {}, timeout?: number) {
    const msg = await this.sock.call({ method, params }, timeout);
    if (msg.type === "error") throw new DriverError(String(msg.message ?? msg.error ?? `${method} failed`));
    return (msg.result ?? {}) as Record<string, unknown>;
  }

  private async cmd(method: string, params: Record<string, unknown> = {}, timeout?: number) {
    await this.started;
    return this.send(method, params, timeout);
  }

  private async contexts() {
    const { contexts } = (await this.cmd("browsingContext.getTree", { maxDepth: 0 })) as { contexts: BidiContext[] };
    return contexts;
  }

  private async context(tab: number | undefined) {
    const all = await this.contexts();
    if (!all.length) throw new DriverError("The profile has no open tab. Use open_url with new_tab.");
    const c = all[tab ?? 0];
    if (!c) throw new DriverError(`There's no tab ${tab}. The profile has ${all.length} tab${all.length === 1 ? "" : "s"} (0–${all.length - 1}).`);
    return c.context;
  }

  private async evaluate(context: string, expression: string) {
    const r = (await this.cmd("script.evaluate", {
      expression,
      target: { context, sandbox: WORLD },
      awaitPromise: true,
      resultOwnership: "none",
    })) as { type: string; result?: { value?: unknown }; exceptionDetails?: { text?: string } };
    if (r.type === "exception") throw new DriverError(r.exceptionDetails?.text ?? "The page script failed.");
    return r.result?.value;
  }

  async tabs() {
    const all = await this.contexts();
    const out: Tab[] = [];
    for (const [index, c] of all.entries()) {
      let title = "";
      try {
        title = String((await this.evaluate(c.context, "document.title")) ?? "");
      } catch {
        /* loading */
      }
      out.push({ index, url: c.url, title });
    }
    return out;
  }

  async open(url: string, opts: { tab?: number; newTab?: boolean }) {
    const href = checkUrl(url);
    const context =
      opts.newTab || !(await this.contexts()).length
        ? ((await this.cmd("browsingContext.create", { type: "tab" })) as { context: string }).context
        : await this.context(opts.tab);
    await this.cmd("browsingContext.navigate", { context, url: href, wait: "complete" }, LOAD_TIMEOUT);
    const all = await this.contexts();
    const index = Math.max(0, all.findIndex((c) => c.context === context));
    let title = "";
    try {
      title = String((await this.evaluate(context, "document.title")) ?? "");
    } catch {
      /* fine */
    }
    return { index, url: all[index]?.url ?? href, title };
  }

  async read(tab: number | undefined, maxChars: number) {
    return JSON.parse(String(await this.evaluate(await this.context(tab), READ_SCRIPT(maxChars)))) as PageRead;
  }

  private async front(tab: number | undefined) {
    const context = await this.context(tab);
    await this.cmd("browsingContext.activate", { context });
    return context;
  }

  async click(tab: number | undefined, selector: string) {
    const context = await this.front(tab);
    const { x, y } = located(await this.evaluate(context, LOCATE_SCRIPT(selector)), selector);
    await this.cmd("input.performActions", {
      context,
      actions: [
        {
          type: "pointer",
          id: "mouse",
          parameters: { pointerType: "mouse" },
          actions: [
            { type: "pointerMove", x, y, duration: 50 },
            { type: "pointerDown", button: 0 },
            { type: "pause", duration: 40 + Math.round(Math.random() * 60) },
            { type: "pointerUp", button: 0 },
          ],
        },
      ],
    });
  }

  async type(tab: number | undefined, selector: string | undefined, text: string, submit: boolean) {
    if (selector) await this.click(tab, selector);
    const context = await this.front(tab);
    const keys: Record<string, unknown>[] = [];
    for (const ch of [...text, ...(submit ? ["\uE007"] : [])]) keys.push({ type: "keyDown", value: ch }, { type: "keyUp", value: ch });
    if (keys.length) await this.cmd("input.performActions", { context, actions: [{ type: "key", id: "keyboard", actions: keys }] }, 60_000);
  }

  async screenshot(tab: number | undefined) {
    const context = await this.front(tab);
    const { data } = (await this.cmd("browsingContext.captureScreenshot", { context }, 30_000)) as { data: string };
    return data;
  }

  close() {
    // end our session so a script can start its own later
    void this.started
      .then(() => this.send("session.end", {}, 3000))
      .catch(() => undefined)
      .finally(() => this.sock.close());
  }
}

export const driverFor = (automation: { wsEndpoint: string; protocol: "cdp" | "webDriverBiDi" }): PageDriver =>
  automation.protocol === "cdp" ? new CdpDriver(automation.wsEndpoint) : new BidiDriver(automation.wsEndpoint);
