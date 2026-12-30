import { describe, expect, it, vi } from "vitest";
import { ChromeWindow, FirefoxWindow, layoutBounds, replayCommand, startSync, type SyncBatch, type ToolWindow } from "./windowSync";
import { FirefoxControl } from "./firefoxControl";

vi.mock("./geo", () => ({ isPhoneFrame: (url?: string) => /^devtools:/i.test(url ?? "") }));

const area = { x: 0, y: 40, width: 1920, height: 1000 };

describe("arranging windows", () => {
  it("grid: every window gets its own spot inside the screen, none overlapping", () => {
    for (const n of [1, 2, 3, 4, 6, 9, 13]) {
      const spots = layoutBounds(n, area, "grid");
      expect(spots).toHaveLength(n);
      for (const s of spots) {
        expect(s.left).toBeGreaterThanOrEqual(0);
        expect(s.top).toBeGreaterThanOrEqual(40);
        expect(s.left + s.width).toBeLessThanOrEqual(1920);
        expect(s.top + s.height).toBeLessThanOrEqual(1040);
      }
      const keys = new Set(spots.map((s) => `${s.left},${s.top}`));
      expect(keys.size).toBe(n);
    }
    expect(layoutBounds(2, area, "grid")).toEqual([
      { left: 0, top: 40, width: 960, height: 1000 },
      { left: 960, top: 40, width: 960, height: 1000 },
    ]);
  });

  it("cascade: same size, each a step further, inside the screen", () => {
    const spots = layoutBounds(5, area, "cascade");
    expect(new Set(spots.map((s) => `${s.width}x${s.height}`)).size).toBe(1);
    expect(spots[1].left - spots[0].left).toBe(32);
    for (const s of spots) expect(s.top + s.height).toBeLessThanOrEqual(1040);
    expect(layoutBounds(0, area, "cascade")).toEqual([]);
  });
});

describe("synchronizer: what's done again in the other windows", () => {
  it("a click lands on the same place relative to the page, in a window of another size", () => {
    const cmd = replayCommand({ k: "mousedown", x: 100, y: 50, b: 0, c: 1, m: 0, s: [1000, 500] }, [500, 1000]);
    expect(cmd).toEqual({
      method: "Input.dispatchMouseEvent",
      params: { type: "mousePressed", x: 50, y: 100, button: "left", clickCount: 1, modifiers: 0 },
    });
    expect(replayCommand({ k: "mouseup", x: 10, y: 10, b: 2, c: 1, m: 0, s: [100, 100] }, [100, 100])?.params).toMatchObject({ type: "mouseReleased", button: "right" });
  });

  it("typing a letter gives the letter; Ctrl+A and Enter are keys without text", () => {
    expect(replayCommand({ k: "keydown", key: "a", code: "KeyA", kc: 65, m: 0, loc: 0 }, [1, 1])?.params).toMatchObject({ type: "keyDown", text: "a" });
    expect(replayCommand({ k: "keydown", key: "a", code: "KeyA", kc: 65, m: 2, loc: 0 }, [1, 1])?.params).toMatchObject({ type: "rawKeyDown", modifiers: 2 });
    expect(replayCommand({ k: "keydown", key: "a", code: "KeyA", kc: 65, m: 2, loc: 0 }, [1, 1])?.params).not.toHaveProperty("text");
    expect(replayCommand({ k: "keydown", key: "Enter", code: "Enter", kc: 13, m: 0, loc: 0 }, [1, 1])?.params).toMatchObject({ type: "rawKeyDown", key: "Enter" });
    expect(replayCommand({ k: "keyup", key: "a", code: "KeyA", kc: 65, m: 0, loc: 0 }, [1, 1])?.params).toMatchObject({ type: "keyUp" });
  });

  it("scrolling and dragging", () => {
    expect(replayCommand({ k: "wheel", x: 10, y: 10, dx: 0, dy: 120, m: 0, s: [100, 100] }, [200, 200])?.params).toMatchObject({ type: "mouseWheel", x: 20, y: 20, deltaY: 120 });
    expect(replayCommand({ k: "mousemove", x: 10, y: 10, bs: 1, m: 0, s: [100, 100] }, [100, 100])?.params).toMatchObject({ type: "mouseMoved", button: "left", buttons: 1 });
  });
});

describe("synchronizer: main window to followers, any engine", () => {
  const fake = (id: string, batches: SyncBatch[][] = []) => {
    const replays: { tab: number; n: number; url?: string }[] = [];
    let listening = false;
    const w: ToolWindow = {
      id,
      engine: "firefox",
      closed: () => false,
      setBounds: async () => undefined,
      listen: async (on) => void (listening = on),
      take: async () => batches.shift() ?? [],
      replay: async (tab, events, url) => void replays.push({ tab, n: events.length, ...(url ? { url } : {}) }),
    };
    return { w, replays, isListening: () => listening };
  };
  const click = { k: "mousedown" as const, x: 1, y: 1, b: 0, c: 1, m: 0, s: [10, 10] as [number, number] };

  it("passes input on by tab, follows a new address only without input just before, and stops", async () => {
    const main = fake("main", [
      [{ tab: 0, events: [], href: "https://a.test/", visible: true }],
      [{ tab: 0, events: [click], href: "https://a.test/", visible: true }, { tab: 1, events: [], href: "https://b.test/", visible: false }],
      // a background tab moving on by itself isn't followed
      [{ tab: 1, events: [], href: "https://b.test/next", visible: false }],
      // covered window (macOS calls it hidden), but the person clicks in it
      [{ tab: 0, events: [click, click], href: "https://a.test/", visible: false }],
    ]);
    const f = fake("f");
    const sync = startSync(main.w, [f.w], () => undefined);
    await vi.waitFor(() => expect(f.replays).toHaveLength(2), { timeout: 2000 });
    expect(main.isListening()).toBe(true);
    expect(f.replays).toEqual([
      { tab: 0, n: 1 },
      { tab: 0, n: 2 },
    ]);
    await sync.stop();
    expect(sync.running).toBe(false);
    expect(main.isListening()).toBe(false);
  });

  it("a new address in the main window's tab, with no input before it, is opened in the followers", async () => {
    const main = fake("main", [
      [{ tab: 0, events: [], href: "https://a.test/", visible: true }],
      [{ tab: 0, events: [], href: "https://a.test/page2", visible: true }],
    ]);
    const f = fake("f");
    const sync = startSync(main.w, [f.w], () => undefined);
    await vi.waitFor(() => expect(f.replays).toEqual([{ tab: 0, n: 0, url: "https://a.test/page2" }]), { timeout: 2000 });
    await sync.stop();
  });

  it("a covered main window (hidden, says macOS): a new address in the tab last worked in is still followed", async () => {
    const main = fake("main", [
      [{ tab: 0, events: [], href: "https://a.test/", visible: true }],
      [{ tab: 0, events: [], href: "https://a.test/", visible: false }],
      [{ tab: 0, events: [], href: "https://a.test/next", visible: false }],
    ]);
    const f = fake("f");
    const sync = startSync(main.w, [f.w], () => undefined);
    await vi.waitFor(() => expect(f.replays).toEqual([{ tab: 0, n: 0, url: "https://a.test/next" }]), { timeout: 2000 });
    await sync.stop();
  });

  it("stops by itself when the main window closes", async () => {
    const main = fake("main");
    let closed = false;
    main.w.closed = () => closed;
    const onStop = vi.fn();
    const sync = startSync(main.w, [fake("f").w], onStop);
    closed = true;
    await vi.waitFor(() => expect(onStop).toHaveBeenCalledWith("The main window was closed."), { timeout: 2000 });
    expect(sync.running).toBe(false);
  });
});

describe("DiceFox window tools connection", () => {
  it("sends the secret first, then requests; passes noted input on; refuses nothing else", async () => {
    const net = await import("net");
    const lines: string[] = [];
    const server = net.createServer((s) => {
      let buf = "";
      s.on("data", (d) => {
        buf += d.toString();
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          lines.push(line);
          if (line === "secret!") continue;
          const msg = JSON.parse(line);
          if (msg.t === "listen") s.write(`${JSON.stringify({ t: "ev", tab: 1, e: click })}\n`);
          if (msg.t === "tabs") s.write(`${JSON.stringify({ t: "ok", id: msg.id, tabs: [{ href: "https://a.test/", title: "A", v: true, s: [800, 600] }, { href: "https://b.test/", title: "B", v: false, s: [800, 600] }] })}\n`);
          else if (msg.t === "bounds") s.write(`${JSON.stringify({ t: "err", id: msg.id, m: "no window" })}\n`);
          else s.write(`${JSON.stringify({ t: "ok", id: msg.id })}\n`);
        }
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    const port = (server.address() as { port: number }).port;
    const control = new FirefoxControl(port, "secret!");
    const w = new FirefoxWindow("fx", control, () => true);
    await w.listen(true);
    await vi.waitFor(async () => {
      const batches = await w.take();
      expect(batches[1]).toMatchObject({ tab: 1, events: [click], href: "https://b.test/", visible: false });
    });
    await w.replay(0, [click], "https://c.test/");
    await expect(w.setBounds({ left: 0, top: 0, width: 10, height: 10 })).rejects.toThrow("no window");
    expect(lines[0]).toBe("secret!");
    expect(JSON.parse(lines.find((l) => l.includes('"replay"'))!)).toMatchObject({ t: "replay", tab: 0, e: [click], url: "https://c.test/" });
    control.close();
    expect(w.closed()).toBe(true);
    server.close();
  });
  const click = { k: "mousedown" as const, x: 1, y: 1, b: 0, c: 1, m: 0, s: [10, 10] as [number, number] };
});

describe("DiceCore follower: which tab gets the input", () => {
  /** a DevTools pipe with a start page and a form, listed in the given order; `shown`: the visible one */
  const fakeCdp = (urls: string[], shown: string | null) => {
    const sent: { method: string; session?: string }[] = [];
    const cdp = {
      isClosed: false,
      send: async (method: string, params: Record<string, unknown> = {}, _t?: number, session?: string) => {
        sent.push({ method, session });
        if (method === "Target.getTargets") return { targetInfos: urls.map((url, i) => ({ targetId: `t${i}`, type: "page", url })) };
        if (method === "Target.attachToTarget") return { sessionId: `s-${params.targetId}` };
        if (method === "Runtime.evaluate") return { result: { value: shown !== null && session === `s-t${urls.indexOf(shown)}` ? "visible" : "hidden" } };
        if (method === "Page.getLayoutMetrics") return { cssLayoutViewport: { clientWidth: 10, clientHeight: 10 } };
        return {};
      },
    };
    return { cdp, input: () => sent.filter((m) => m.method.startsWith("Input.")).map((m) => m.session) };
  };
  const press = { k: "mousedown" as const, x: 1, y: 1, b: 0, c: 1, m: 0, s: [10, 10] as [number, number] };

  it("a covered main window: the tab at the same address, though tabs are listed in another order", async () => {
    // the follower shows its start page, and lists the form first
    const f = fakeCdp(["https://site.test/form", "file:///start_page.html"], "file:///start_page.html");
    await new ChromeWindow("f", f.cdp as never).replay(1, [press], undefined, "covered", "https://site.test/form");
    expect(f.input()).toEqual(["s-t0"]);
  });

  it("no tab at that address: the follower's shown tab", async () => {
    const f = fakeCdp(["https://site.test/a", "https://site.test/b"], "https://site.test/b");
    await new ChromeWindow("f", f.cdp as never).replay(0, [press], undefined, true, "https://site.test/form");
    expect(f.input()).toEqual(["s-t1"]);
  });

  it("the follower shows another tab: the one at the main tab's address still gets the input", async () => {
    const f = fakeCdp(["file:///start_page.html", "https://site.test/form"], "file:///start_page.html");
    await new ChromeWindow("f", f.cdp as never).replay(0, [press], undefined, true, "https://site.test/form");
    expect(f.input()).toEqual(["s-t1"]);
  });
});

describe("synchronizer: the main DiceCore window's tabs", () => {
  // tab 1 is a page that never answers (an error page); tab 2 is the one the person works in
  const mainCdp = () => {
    const listening = new Set<string>();
    let readsOfStuck = 0;
    const cdp = {
      isClosed: false,
      send: (method: string, params: Record<string, unknown> = {}, timeout = 5000, session?: string) => {
        if (method === "Target.getTargets")
          return Promise.resolve({ targetInfos: ["file:///start_page.html", "https://facebook/", "https://site.test/form"].map((url, i) => ({ targetId: `t${i}`, type: "page", url })) });
        if (method === "Target.attachToTarget") return Promise.resolve({ sessionId: `s-${params.targetId}` });
        if (session === "s-t1") {
          readsOfStuck++;
          return new Promise((_, no) => setTimeout(() => no(new Error("timeout")), timeout));
        }
        if (method === "Page.createIsolatedWorld") return Promise.resolve({ executionContextId: 1 });
        if (method === "Runtime.evaluate" && !String(params.expression).includes("JSON.stringify({ e:")) {
          listening.add(session!);
          return Promise.resolve({});
        }
        if (method === "Runtime.evaluate") {
          const e = session === "s-t2" ? [{ k: "mousedown", x: 1, y: 1, b: 0, c: 1, m: 0, s: [10, 10] }] : [];
          return Promise.resolve({ result: { value: JSON.stringify({ e, href: session === "s-t2" ? "https://site.test/form" : "file:///start_page.html", v: "hidden" }) } });
        }
        return Promise.resolve({});
      },
    };
    return { cdp, listening, stuckReads: () => readsOfStuck };
  };

  it("every page listens before the synchronizer counts as started", async () => {
    const m = mainCdp();
    await new ChromeWindow("m", m.cdp as never).listen(true);
    expect([...m.listening].sort()).toEqual(["s-t0", "s-t2"]);
  });

  it("a page that doesn't answer doesn't hold up the others, and isn't asked again every round", async () => {
    const m = mainCdp();
    const w = new ChromeWindow("m", m.cdp as never);
    const t0 = Date.now();
    const first = await w.take();
    expect(Date.now() - t0).toBeLessThan(2500); // one wait for the stuck page, not one per step
    expect(first.map((b) => [b.tab, b.events.length])).toEqual([[0, 0], [2, 1]]);
    const asked = m.stuckReads();
    await w.take();
    expect(m.stuckReads()).toBe(asked);
  });
});
