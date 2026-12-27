import { describe, expect, it, vi } from "vitest";
import { layoutBounds, replayCommand } from "./windowSync";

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
