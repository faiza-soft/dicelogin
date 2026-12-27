import { describe, expect, it } from "vitest";
import { cookieSummary, parseCookies } from "./cookies.js";

describe("parseCookies", () => {
  it("reads a cookie-editor JSON export", () => {
    const { cookies, errors, format } = parseCookies(
      JSON.stringify([
        { domain: ".example.com", name: "sid", value: "abc", path: "/", secure: true, httpOnly: true, sameSite: "no_restriction", expirationDate: 1893456000.7, hostOnly: false },
        { domain: "www.example.com", name: "pref", value: "dark", path: "/app", hostOnly: true, session: true, sameSite: "unspecified" },
      ]),
    );
    expect(format).toBe("json");
    expect(errors).toEqual([]);
    expect(cookies).toEqual([
      { name: "sid", value: "abc", domain: "example.com", hostOnly: false, path: "/", secure: true, httpOnly: true, sameSite: "None", expires: 1893456000 },
      { name: "pref", value: "dark", domain: "www.example.com", hostOnly: true, path: "/app", secure: false, httpOnly: false },
    ]);
  });

  it("reads Playwright storageState and millisecond expiry", () => {
    const { cookies } = parseCookies(JSON.stringify({ cookies: [{ name: "a", value: "1", domain: "x.com", path: "/", expires: 1893456000000 }] }));
    expect(cookies[0].expires).toBe(1893456000);
  });

  it("reads Netscape cookies.txt incl. #HttpOnly_ lines", () => {
    const { cookies, format } = parseCookies(
      "# Netscape HTTP Cookie File\n.example.org\tTRUE\t/\tTRUE\t1893456000\ttoken\tt0k\n#HttpOnly_shop.example.net\tFALSE\t/cart\tFALSE\t0\tcart\t42\n",
    );
    expect(format).toBe("netscape");
    expect(cookies).toEqual([
      { name: "token", value: "t0k", domain: "example.org", hostOnly: false, path: "/", secure: true, httpOnly: false, expires: 1893456000 },
      { name: "cart", value: "42", domain: "shop.example.net", hostOnly: true, path: "/cart", secure: false, httpOnly: true },
    ]);
  });

  it("drops SameSite=None on non-secure cookies (browsers reject it)", () => {
    const { cookies } = parseCookies(JSON.stringify([{ domain: "a.com", name: "x", value: "1", sameSite: "none", secure: false }]));
    expect(cookies[0].sameSite).toBeUndefined();
  });

  it("reads JSON written as base64, with line breaks too", () => {
    const json = JSON.stringify([{ domain: ".example.com", name: "sid", value: "a b+c", path: "/", secure: true, expirationDate: 1893456000 }]);
    const b64 = Buffer.from(json).toString("base64");
    const r = parseCookies(b64.replace(/(.{20})/g, "$1\n"));
    expect(r.format).toBe("base64-json");
    expect(r.cookies).toEqual([expect.objectContaining({ domain: "example.com", name: "sid", value: "a b+c", hostOnly: false })]);
    expect(parseCookies(Buffer.from("not cookies").toString("base64")).cookies).toEqual([]);
  });

  it("refuses name=value header strings — they have no site", () => {
    const r = parseCookies("a=b; c=d");
    expect(r.cookies).toEqual([]);
    expect(r.errors[0]).toMatch(/no website/);
  });

  it("keeps good cookies and reports bad ones", () => {
    const r = parseCookies(JSON.stringify([{ domain: "ok.com", name: "a", value: "1" }, { domain: "bad domain!", name: "b", value: "2" }]));
    expect(r.cookies).toHaveLength(1);
    expect(r.errors).toEqual(['Cookie "b" has an invalid domain']);
  });

  it("de-duplicates by name + domain + path (last wins)", () => {
    const r = parseCookies(JSON.stringify([{ domain: "a.com", name: "x", value: "1" }, { domain: "a.com", name: "x", value: "2" }]));
    expect(r.cookies.map((c) => c.value)).toEqual(["2"]);
  });

  it("summarizes by site without values", () => {
    const { cookies } = parseCookies(JSON.stringify([
      { domain: "www.a.com", name: "1", value: "x" },
      { domain: ".a.com", name: "2", value: "x" },
      { domain: "b.org", name: "3", value: "x" },
    ]));
    expect(cookieSummary(cookies)).toEqual({ count: 3, sites: [{ site: "a.com", count: 2 }, { site: "b.org", count: 1 }] });
  });
});
