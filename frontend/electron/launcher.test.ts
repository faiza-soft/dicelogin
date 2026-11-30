import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, describe, expect, it } from "vitest";
import { cookiesPending, readCookies } from "./cookies";
import { buildUserJs, fxCookiesPending } from "./firefox";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dicelogin-unit-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe("readCookies (data coming from the renderer)", () => {
  it("keeps valid cookies and drops anything malformed", () => {
    const raw = JSON.stringify([
      { name: "ok", value: "1", domain: "example.com", hostOnly: false, path: "/", secure: true, httpOnly: false },
      { name: "badDomain", value: "1", domain: "bad domain", hostOnly: false, path: "/" },
      { name: "badPath", value: "1", domain: "a.com", hostOnly: false, path: "nope" },
      { name: "header-injection", value: "a\r\nSet-Cookie: x", domain: "a.com", hostOnly: false, path: "/" },
      null,
    ]);
    expect(readCookies(raw).map((c) => c.name)).toEqual(["ok"]);
  });

  it("treats empty input as no cookies and rejects non-JSON", () => {
    expect(readCookies("")).toEqual([]);
    expect(readCookies(null)).toEqual([]);
    expect(() => readCookies("{not json")).toThrow(/Import them again/);
  });
});

describe("cookies are added once per import", () => {
  it("is pending until a marker with the same content exists", () => {
    const dir = path.join(tmp, "chrome");
    fs.mkdirSync(dir);
    const raw = '[{"name":"a"}]';
    expect(cookiesPending(dir, raw)).toBe(true);
    expect(cookiesPending(dir, "")).toBe(false);
    // same hash format for Chrome and Firefox markers
    fs.writeFileSync(path.join(dir, ".dicelogin-cookies"), crypto.createHash("sha256").update(raw).digest("hex"));
    expect(cookiesPending(dir, raw)).toBe(false);
    expect(fxCookiesPending(dir, raw)).toBe(false);
    expect(cookiesPending(dir, '[{"name":"b"}]')).toBe(true); // re-import → add again
  });
});

describe("Firefox user.js", () => {
  const base = { userAgent: "UA/1.0", fingerprint: null };

  it("routes all traffic through the proxy with no direct fallback", () => {
    const js = buildUserJs(base, { scheme: "http", host: "127.0.0.1", port: 8000 });
    expect(js).toContain('user_pref("network.proxy.type", 1);');
    expect(js).toContain('user_pref("network.proxy.http", "127.0.0.1");');
    expect(js).toContain('user_pref("network.proxy.ssl_port", 8000);');
    expect(js).toContain('user_pref("network.proxy.failover_direct", false);');
    expect(js).toContain('user_pref("general.useragent.override", "UA/1.0");');
  });

  it("uses remote DNS for SOCKS so lookups don't leak", () => {
    const js = buildUserJs(base, { scheme: "socks5", host: "s.example", port: 1080 });
    expect(js).toContain('user_pref("network.proxy.socks_version", 5);');
    expect(js).toContain('user_pref("network.proxy.socks_remote_dns", true);');
  });

  it("applies WebRTC protection and a custom language", () => {
    const js = buildUserJs({ ...base, fingerprint: { webrtc: "protect", language: "custom", customLanguage: "de-DE" } }, null);
    expect(js).toContain('user_pref("network.proxy.type", 0);');
    expect(js).toContain('user_pref("media.peerconnection.ice.no_host", true);');
    expect(js).toContain('user_pref("intl.accept_languages", "de-DE, de");');
  });

  it("ignores an invalid language and escapes values safely", () => {
    const js = buildUserJs({ userAgent: 'x"); evil("', fingerprint: { language: "custom", customLanguage: '"; bad' } }, null);
    expect(js).not.toContain("intl.accept_languages");
    expect(js).toContain('user_pref("general.useragent.override", "x\\"); evil(\\"");');
  });
});
