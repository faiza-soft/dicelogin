import { describe, expect, it } from "vitest";
import { bySite, formatCookies, toBase64Json, toCookieEditorJson, toNetscape, toPlaywright, type Cookie } from "./cookieFormats";

const list: Cookie[] = [
  { name: "sid", value: "abc", domain: "example.com", hostOnly: false, path: "/", secure: true, httpOnly: true, sameSite: "Lax", expires: 1900000000 },
  { name: "pref", value: "1", domain: "www.example.com", hostOnly: true, path: "/a", secure: false, httpOnly: false },
];

describe("cookie export formats", () => {
  it("Cookie-Editor JSON", () => {
    const out = JSON.parse(toCookieEditorJson(list));
    expect(out[0]).toMatchObject({ domain: ".example.com", hostOnly: false, sameSite: "lax", expirationDate: 1900000000, session: false });
    expect(out[1]).toMatchObject({ domain: "www.example.com", session: true, sameSite: "unspecified" });
    expect(out[1].expirationDate).toBeUndefined();
  });

  it("Netscape cookies.txt", () => {
    const lines = toNetscape(list).trim().split("\n");
    expect(lines[0]).toBe("# Netscape HTTP Cookie File");
    expect(lines[3]).toBe("#HttpOnly_.example.com\tTRUE\t/\tTRUE\t1900000000\tsid\tabc");
    expect(lines[4]).toBe("www.example.com\tFALSE\t/a\tFALSE\t0\tpref\t1");
  });

  it("Playwright storage state", () => {
    const out = JSON.parse(toPlaywright(list));
    expect(out.origins).toEqual([]);
    expect(out.cookies[1]).toMatchObject({ domain: "www.example.com", expires: -1, sameSite: "Lax" });
  });

  it("Base64 JSON is the Cookie-Editor JSON, on one line", () => {
    const b64 = toBase64Json([...list, { ...list[0], value: "ä ✓" }]);
    expect(b64).toMatch(/^[A-Za-z0-9+/]+=*$/);
    const json = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    expect(JSON.parse(json)).toEqual(JSON.parse(toCookieEditorJson([...list, { ...list[0], value: "ä ✓" }])));
    expect(formatCookies(list, "base64")).toBe(toBase64Json(list));
  });

  it("groups by site", () => {
    expect(bySite(list).map(([site, c]) => [site, c.length])).toEqual([["example.com", 2]]);
  });
});
