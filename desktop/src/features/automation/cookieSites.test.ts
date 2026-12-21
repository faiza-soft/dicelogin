import { describe, expect, it } from "vitest";
import { DEFAULT_ROBOT, parseSites, robotForm, robotParams, robotReady } from "./cookieSites";

describe("Cookie Robot sites", () => {
  it("reads one per line or with commas, adds https, drops repeats", () => {
    expect(parseSites("bbc.com\nhttp://a.com/x, bbc.com\r\n\n https://b.org ")).toEqual({ sites: ["https://bbc.com", "http://a.com/x", "https://b.org"], bad: [] });
  });

  it("tells what isn't a site", () => {
    expect(parseSites("hello\nfile://c/x\njavascript:alert(1)\nok.com")).toEqual({ sites: ["https://ok.com"], bad: ["hello", "file://c/x", "javascript:alert(1)"] });
  });

  it("is ready only with sites and sensible times", () => {
    expect(robotReady(DEFAULT_ROBOT)).toBe(false);
    expect(robotReady({ ...DEFAULT_ROBOT, sites: "bbc.com" })).toBe(true);
    expect(robotReady({ ...DEFAULT_ROBOT, sites: "bbc.com oops" })).toBe(false);
    expect(robotReady({ ...DEFAULT_ROBOT, sites: "bbc.com", minSeconds: 30, maxSeconds: 10 })).toBe(false);
    expect(robotReady({ ...DEFAULT_ROBOT, sites: Array.from({ length: 101 }, (_, i) => `s${i}.com`).join("\n") })).toBe(false);
  });

  it("a schedule's settings come back the same", () => {
    const p = robotParams({ sites: "bbc.com\ncnn.com", pagesPerSite: 3, minSeconds: 5, maxSeconds: 9 });
    expect(robotParams(robotForm(p))).toEqual(p);
  });
});
