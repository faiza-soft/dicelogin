import { describe, expect, it } from "vitest";
import { readRobotOptions, safeLinks } from "./cookieRobot";

describe("Cookie Robot", () => {
  it("follows only pages of the same site that change nothing", () => {
    const links = safeLinks(
      [
        "https://www.shop.com/news/today#top",
        "https://shop.com/news/today",
        "https://shop.com/about",
        "https://other.com/about",
        "https://shop.com/account/logout",
        "https://shop.com/cart",
        "https://shop.com/item?action=delete&id=4",
        "https://shop.com/files/setup.exe",
        "https://shop.com/",
        "mailto:hi@shop.com",
        "javascript:void(0)",
        "",
      ],
      "https://www.shop.com/",
    );
    expect(links).toEqual(["https://www.shop.com/news/today", "https://shop.com/news/today", "https://shop.com/about"]);
  });

  it("keeps web addresses once each, and times within limits", () => {
    const o = readRobotOptions({ sites: ["https://a.com", "https://a.com", "file:///c:/x", "javascript:alert(1)", 5, "nope"], pagesPerSite: 99, minSeconds: 60, maxSeconds: 5 });
    expect(o).toEqual({ sites: ["https://a.com"], pagesPerSite: 5, minSeconds: 60, maxSeconds: 60 });
    expect(readRobotOptions({})).toEqual({ sites: [], pagesPerSite: 2, minSeconds: 8, maxSeconds: 20 });
  });
});
