import { describe, expect, it } from "vitest";
import { stepZoom, zoomKey } from "./zoomSteps";

const key = (k: string, mods: Partial<{ control: boolean; meta: boolean; alt: boolean }> = { control: true }) => ({
  type: "keyDown",
  control: false,
  meta: false,
  alt: false,
  ...mods,
  key: k,
});

describe("interface size", () => {
  it("steps up and down and stays at the ends", () => {
    expect(stepZoom(1, 1)).toBe(1.1);
    expect(stepZoom(1, -1)).toBe(0.9);
    expect(stepZoom(2, 1)).toBe(2);
    expect(stepZoom(0.8, -1)).toBe(0.8);
    expect(stepZoom(1.3, 1)).toBe(1.5); // an odd value snaps to the nearest step first
  });

  it("knows the zoom keys", () => {
    expect(zoomKey(key("="))).toBe(1);
    expect(zoomKey(key("+"))).toBe(1);
    expect(zoomKey(key("-"))).toBe(-1);
    expect(zoomKey(key("0"))).toBe(0);
    expect(zoomKey(key("=", { meta: true }))).toBe(1); // Mac
    expect(zoomKey(key("=", {}))).toBeNull(); // no Ctrl
    expect(zoomKey(key("=", { control: true, alt: true }))).toBeNull();
    expect(zoomKey(key("a"))).toBeNull();
    expect(zoomKey({ ...key("="), type: "keyUp" })).toBeNull();
  });
});
