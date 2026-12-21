import { describe, expect, it } from "vitest";
import type { CdpPipe } from "./cdpPipe";
import { fitPhone, phoneWindow, startPhoneView } from "./phoneView";

const pixel = { width: 412, height: 915, dpr: 2.625 };

/** A window that Chrome keeps at least 516 px wide, with a 16 × 95 frame */
const fakeChrome = () => {
  let bounds = { left: 1500, top: 300, width: 1200, height: 800, windowState: "maximized" };
  const calls: { method: string; params: Record<string, unknown>; sessionId?: string }[] = [];
  const cdp = {
    isClosed: false,
    send: async (method: string, params: Record<string, unknown> = {}, _ms?: number, sessionId?: string) => {
      calls.push({ method, params, sessionId });
      if (method === "Browser.getWindowForTarget") return { windowId: 1, bounds };
      if (method === "Browser.setWindowBounds") {
        bounds = { ...bounds, ...(params.bounds as object) };
        bounds.width = Math.max(516, bounds.width);
      }
      if (method === "Target.attachToTarget") return { sessionId: "measure" };
      if (method === "Runtime.evaluate") return { result: { value: [16, 95, bounds.width - 16] } };
      return {};
    },
  };
  return { cdp: cdp as unknown as CdpPipe, calls, bounds: () => bounds, resize: (b: object) => (bounds = { ...bounds, ...b }) };
};

describe("phone view", () => {
  it("fills the window and keeps the phone's width", () => {
    const fit = fitPhone(pixel, { width: 500, height: 805 });
    expect(fit.width).toBe(412);
    expect(fit.scale).toBeCloseTo(500 / 412);
    expect(fit.height).toBe(663);
    // a wide window: still a phone, not one huge strip of it
    expect(fitPhone(pixel, { width: 1900, height: 900 }).height).toBeGreaterThanOrEqual(545);
    expect(phoneWindow(pixel, 700)).toEqual({ width: 500, height: 700 });
    expect(phoneWindow({ width: 800, height: 1280, dpr: 2 }).width).toBe(800);
  });

  it("shapes the window inside the display and follows its size", async () => {
    const f = fakeChrome();
    const view = await startPhoneView(f.cdp, pixel, "t1", { mouseAsTouch: true, workArea: () => ({ left: 0, top: 0, width: 1920, height: 1032 }) });
    const b = f.bounds();
    expect(b).toMatchObject({ windowState: "normal", width: 516, left: 1404 });
    expect(b.top + b.height).toBeLessThanOrEqual(1032);
    await view.apply("s1", "t1");
    const metrics = () => f.calls.filter((c) => c.method === "Emulation.setDeviceMetricsOverride" && c.sessionId === "s1");
    expect(metrics()[0].params).toMatchObject({ width: 412, mobile: true, deviceScaleFactor: 2.625, screenHeight: 915, dontSetVisibleSize: true });
    expect(f.calls.some((c) => c.method === "Emulation.setEmitTouchEventsForMouse")).toBe(true);
    f.resize({ width: 616 });
    await new Promise((r) => setTimeout(r, 1300));
    expect(metrics()).toHaveLength(2);
    expect(metrics()[1].params).toMatchObject({ width: 412, scale: 600 / 412 });
    view.forget("s1");
    (f.cdp as unknown as { isClosed: boolean }).isClosed = true;
  });

  it("leaves the window alone without one, and the mouse alone for automation", async () => {
    const f = fakeChrome();
    const view = await startPhoneView(f.cdp, pixel, "t1", { headless: true });
    await view.apply("s1", "t1");
    expect(f.calls.map((c) => c.method)).toEqual(["Emulation.setDeviceMetricsOverride"]);
    expect(f.calls[0].params).toMatchObject({ width: 412, height: 787, mobile: true });
    expect(f.calls[0].params).not.toHaveProperty("dontSetVisibleSize");
  });
});
