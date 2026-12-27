import { describe, expect, it } from "vitest";
import { parseDelimited } from "../../electron/spreadsheet";
import { SHEET_TEMPLATE, mapColumns, readProfileSheet, sheetProfilePayload } from "./profileSheet";

const csvRows = (text: string) => text.trim().split("\n").map((l) => l.split(","));

describe("profiles from a spreadsheet", () => {
  it("knows other tools' column names", () => {
    expect(mapColumns(["name", "remark", "group_name", "domain_name", "username", "password", "fakey", "cookie", "proxytype", "proxy_host", "proxy_port", "proxy_user", "proxy_password", "user_agent"])).toEqual({
      name: 0,
      notes: 1,
      group: 2,
      site: 3,
      username: 4,
      password: 5,
      totp: 6,
      cookie: 7,
      proxyType: 8,
      proxyHost: 9,
      proxyPort: 10,
      proxyUser: 11,
      proxyPass: 12,
      userAgent: 13,
    });
  });

  it("reads a proxy line, the system, the account and its start page", () => {
    const { profiles } = readProfileSheet(
      csvRows(`Profile Name,OS,Proxy,Platform,Login,Password,2FA
Shop,macOS,socks5://u:p@1.2.3.4:1080,https://www.Facebook.com/login,me,pw,ABCD EFGH
,Android 14,1.2.3.4:8080:user:pa:ss,,,,`),
    );
    expect(profiles[0]).toMatchObject({
      row: 2,
      name: "Shop",
      os: "mac",
      engine: "chromium",
      proxy: { type: "socks5", host: "1.2.3.4", port: "1080", user: "u", pass: "p" },
      account: { site: "facebook.com", username: "me", password: "pw", totp: "ABCDEFGH" },
      startUrls: ["https://facebook.com"],
    });
    expect(profiles[1]).toMatchObject({ name: "Imported 2", os: "android", proxy: { type: "http", host: "1.2.3.4", port: "8080", user: "user", pass: "pa:ss" }, account: null });
  });

  it("separate proxy columns; a bad proxy keeps the row out with the reason", () => {
    const { profiles } = readProfileSheet(
      csvRows(`name,proxy type,ip,port,proxy user,proxy password
A,SOCKS5,5.6.7.8,1080,u,p
B,http,5.6.7.8,,u,p
C,,none,,,`),
    );
    expect(profiles[0].proxy).toEqual({ type: "socks5", host: "5.6.7.8", port: "1080", user: "u", pass: "p" });
    expect(profiles[1].error).toMatch(/no port/);
    expect(profiles[2]).toMatchObject({ proxy: null });
    expect(profiles[2].error).toBeUndefined();
  });

  it("a sheet without known column names says so", () => {
    const r = readProfileSheet([["foo", "bar"], ["1", "2"]]);
    expect(r.profiles).toEqual([]);
    expect(r.error).toMatch(/name the columns/);
  });

  it("the system comes from the user-agent when there's no system column, and Firefox from the browser", () => {
    const ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:128.0) Gecko/20100101 Firefox/128.0";
    const { profiles } = readProfileSheet([["name", "user agent", "browser"], ["A", ua, ""], ["B", "", "Flower (Firefox)"]]);
    expect(profiles[0]).toMatchObject({ os: "mac", engine: "firefox", userAgent: ua });
    expect(profiles[1]).toMatchObject({ os: "windows", engine: "firefox" });
  });

  it("builds a normal profile body, keeping a user-agent only if it fits the system", () => {
    const { profiles } = readProfileSheet(parseDelimited(SHEET_TEMPLATE));
    expect(profiles.map((p) => p.error)).toEqual([undefined, undefined]);
    const body = sheetProfilePayload(profiles[0], "g1");
    expect(body).toMatchObject({
      name: "Shop 1",
      groupId: "g1",
      tags: ["new", "us"],
      os: { type: "windows" },
      proxy: { setting: "custom", type: "socks5", host: "1.2.3.4", port: 1080, username: "user", password: "pass" },
      platforms: [{ platformKey: "facebook.com", username: "me@example.com", password: "secret" }],
      tabs: [{ url: "https://facebook.com", sortOrder: 1 }],
    });
    expect(body.userAgent).toMatch(/Windows/);
    const winUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
    expect(sheetProfilePayload({ ...profiles[1], userAgent: winUa }, null).userAgent).not.toBe(winUa);
    expect(sheetProfilePayload({ ...profiles[0], userAgent: winUa }, null).userAgent).toBe(winUa);
  });
});
