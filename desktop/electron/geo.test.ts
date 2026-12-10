import net from "net";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { acceptLanguages, applyEnvironmentToChrome, firefoxEnvironmentPrefs, languageForCountry, parseGeo, resolveEnvironment } from "./geo";
import type { CdpEvent, CdpPipe } from "./cdpPipe";
import { tunnelTo } from "./proxyTunnel";

const proxy = { type: "http", host: "127.0.0.1", port: 1, username: null, password: null };
const TOKYO = { ip: "1.2.3.4", countryCode: "JP", timezone: "Asia/Tokyo", latitude: 35.68, longitude: 139.69 };

describe("parsing location answers", () => {
  it("reads ipwho.is", () => {
    expect(
      parseGeo(0, { success: true, ip: "1.2.3.4", country_code: "DE", latitude: 52.5, longitude: 13.4, timezone: { id: "Europe/Berlin" } }),
    ).toMatchObject({ ip: "1.2.3.4", countryCode: "DE", timezone: "Europe/Berlin", latitude: 52.5, longitude: 13.4 });
    expect(parseGeo(0, { success: false })).toBeNull();
    // the start page shows the place
    expect(
      parseGeo(0, { success: true, ip: "1.2.3.4", country: "Germany", region: "Berlin", city: "Berlin", postal: "10115", latitude: 52.5, longitude: 13.4, timezone: { id: "Europe/Berlin" } }),
    ).toMatchObject({ country: "Germany", region: "Berlin", city: "Berlin", postal: "10115" });
  });
  it("reads ipapi.co and refuses nonsense", () => {
    expect(parseGeo(1, { ip: "5.6.7.8", country_code: "US", latitude: 40.7, longitude: -74, timezone: "America/New_York" })?.timezone).toBe(
      "America/New_York",
    );
    expect(parseGeo(1, { ip: "x", timezone: "Not/AZone", latitude: 1, longitude: 1 })).toBeNull();
    expect(parseGeo(1, { ip: "x", timezone: "UTC", latitude: 999, longitude: 1 })).toBeNull();
  });
});

describe("languages", () => {
  it("picks the country's language", () => {
    expect(languageForCountry("de")).toBe("de-DE");
    expect(languageForCountry("BD")).toBe("bn-BD");
    expect(languageForCountry("ZZ")).toBe("en-US");
  });
  it("builds an accept-language list", () => {
    expect(acceptLanguages("de-DE")).toEqual(["de-DE", "de", "en-US", "en"]);
    expect(acceptLanguages("en-GB")).toEqual(["en-GB", "en"]);
  });
});

describe("resolveEnvironment", () => {
  beforeAll(() => {
    process.env.DICELOGIN_TEST_GEO = JSON.stringify(TOKYO);
  });
  afterAll(() => {
    delete process.env.DICELOGIN_TEST_GEO;
  });

  it("matches everything to the proxy by default (old profiles say BasedOnIP)", async () => {
    const env = await resolveEnvironment({ timezone: "BasedOnIP", location: "BasedOnIP", language: "proxy" }, proxy);
    expect(env).toMatchObject({ timezone: "Asia/Tokyo", language: "ja-JP", blockLocation: false });
    expect(env.geolocation).toMatchObject({ latitude: 35.68, longitude: 139.69 });
  });

  it("without a proxy nothing is looked up", async () => {
    const env = await resolveEnvironment({ timezone: "proxy", location: "proxy", language: "proxy" }, null);
    expect(env.timezone).toBeUndefined();
    expect(env.geolocation).toBeUndefined();
    expect(env.language).toBeUndefined();
  });

  it("custom and blocked values win", async () => {
    const env = await resolveEnvironment(
      { timezone: "custom", timezoneCustom: "Europe/Paris", location: "block", language: "custom", customLanguage: "fr-FR" },
      proxy,
    );
    expect(env).toMatchObject({ timezone: "Europe/Paris", blockLocation: true, language: "fr-FR" });
    expect(env.geolocation).toBeUndefined();
  });

  it("an invalid custom time zone is ignored", async () => {
    const env = await resolveEnvironment({ timezone: "custom", timezoneCustom: "Mars/Base" }, null);
    expect(env.timezone).toBeUndefined();
  });
});

describe("Firefox prefs", () => {
  it("fixes the location and language", () => {
    const prefs = Object.fromEntries(
      firefoxEnvironmentPrefs({ geolocation: { latitude: 1, longitude: 2, accuracy: 100 }, language: "de-DE", blockLocation: false, warnings: [] }),
    );
    expect(prefs["geo.provider.network.url"]).toBe('data:application/json,{"location":{"lat":1,"lng":2},"accuracy":100}');
    expect(prefs["geo.provider.ms-windows-location"]).toBe(false);
    expect(prefs["intl.accept_languages"]).toBe("de-DE, de, en-US, en");
  });
  it("blocks location", () => {
    expect(firefoxEnvironmentPrefs({ blockLocation: true, warnings: [] })).toEqual([["geo.enabled", false]]);
  });
});

describe("SOCKS5 tunnel", () => {
  const servers: net.Server[] = [];
  afterEach(() => servers.splice(0).forEach((s) => s.close()));

  const listen = (handler: (s: net.Socket) => void) =>
    new Promise<number>((resolve) => {
      const srv = net.createServer(handler);
      servers.push(srv);
      srv.listen(0, "127.0.0.1", () => resolve((srv.address() as net.AddressInfo).port));
    });

  it("signs in with a password and reaches the target", async () => {
    const target = await listen((s) => s.on("data", (d) => s.write(`echo:${d}`)));
    const seen = { user: "", host: "" };
    const socks = await listen((c) => {
      let step = 0;
      c.on("data", (d) => {
        if (step === 0) {
          step = 1;
          c.write(Buffer.from([5, 2])); // ask for user/password
        } else if (step === 1) {
          step = 2;
          const ulen = d[1];
          seen.user = d.subarray(2, 2 + ulen).toString();
          c.write(Buffer.from([1, 0]));
        } else if (step === 2) {
          step = 3;
          const len = d[4];
          seen.host = d.subarray(5, 5 + len).toString();
          const up = net.connect(target, "127.0.0.1", () => {
            c.write(Buffer.from([5, 0, 0, 1, 127, 0, 0, 1, 0, 0]));
            c.pipe(up).pipe(c);
          });
        }
      });
    });
    const s = await tunnelTo({ type: "socks5", host: "127.0.0.1", port: socks, username: "alice", password: "pw" }, "example.test", 443);
    const answer = await new Promise<string>((resolve) => {
      s.once("data", (d) => resolve(d.toString()));
      s.write("hi");
    });
    s.destroy();
    expect(answer).toBe("echo:hi");
    expect(seen).toEqual({ user: "alice", host: "example.test" });
  });

  it("reports a refused password", async () => {
    const socks = await listen((c) => {
      let step = 0;
      c.on("data", () => {
        c.write(Buffer.from(step++ === 0 ? [5, 2] : [1, 1]));
      });
    });
    await expect(tunnelTo({ type: "socks5", host: "127.0.0.1", port: socks, username: "a", password: "b" }, "x.test", 443)).rejects.toThrow(
      /password was refused/,
    );
  });
});

describe("location lookup goes through the proxy", () => {
  // A proxy that says yes to CONNECT and then hangs up: the lookup must fail. If it succeeds, it went to
  // the internet directly and saw this computer's own location (a real bug once).
  it("never falls back to a direct connection", async () => {
    const { lookupGeo } = await import("./geo");
    const targets: string[] = [];
    const proxy = net.createServer((s) => {
      s.once("data", (d) => {
        targets.push(String(d).split(" ")[1] ?? "");
        s.write("HTTP/1.1 200 Connection established\r\n\r\n");
        setTimeout(() => s.destroy(), 50);
      });
      s.on("error", () => {});
    });
    await new Promise<void>((r) => proxy.listen(0, "127.0.0.1", r));
    const port = (proxy.address() as net.AddressInfo).port;
    const saved = process.env.DICELOGIN_TEST_GEO;
    delete process.env.DICELOGIN_TEST_GEO;
    try {
      const result = await lookupGeo({ type: "http", host: "127.0.0.1", port, username: null, password: null }, { fresh: true }).then(
        (g) => `answered ${g.ip}`,
        () => "failed",
      );
      expect(result).toBe("failed");
      expect(targets.some((t) => t.endsWith(":443"))).toBe(true);
    } finally {
      if (saved !== undefined) process.env.DICELOGIN_TEST_GEO = saved;
      proxy.close();
    }
  }, 60_000);
});

describe("extra protection in new tabs", () => {
  // a DevTools connection that records commands; "addScript" can be made to fail
  const fakeCdp = (failScript: boolean) => {
    const sent: { method: string; sessionId?: string; params: Record<string, unknown> }[] = [];
    const listeners: ((e: CdpEvent) => void)[] = [];
    const cdp = {
      send: async (method: string, params: Record<string, unknown> = {}, _t?: number, sessionId?: string) => {
        sent.push({ method, sessionId, params });
        if (method === "Target.getTargets") return { targetInfos: [] };
        if (failScript && method === "Page.addScriptToEvaluateOnNewDocument") throw new Error("Chrome did not answer");
        return {};
      },
      onEvent: (fn: (e: CdpEvent) => void) => {
        listeners.push(fn);
        return () => undefined;
      },
    } as unknown as CdpPipe;
    const openTab = () =>
      listeners.forEach((l) =>
        l({ method: "Target.attachedToTarget", params: { sessionId: "S1", targetInfo: { type: "page", targetId: "T1" }, waitingForDebugger: true } }),
      );
    return { cdp, sent, openTab };
  };
  const id = { userAgent: "UA", platform: "Win32", protectionScript: "void 0" };
  const settle = () => new Promise((r) => setTimeout(r, 20));

  it("a tab runs once its protection is in", async () => {
    const f = fakeCdp(false);
    await applyEnvironmentToChrome(f.cdp, { blockLocation: false, warnings: [] }, id);
    f.openTab();
    await settle();
    const names = f.sent.map((x) => x.method);
    expect(names.indexOf("Page.addScriptToEvaluateOnNewDocument")).toBeLessThan(names.indexOf("Runtime.runIfWaitingForDebugger"));
    expect(names).not.toContain("Target.closeTarget");
  });

  it("a tab whose protection could not be added is closed, never run", async () => {
    const f = fakeCdp(true);
    const failed: string[] = [];
    await applyEnvironmentToChrome(f.cdp, { blockLocation: false, warnings: [] }, { ...id, onProtectionFailed: (type, error) => failed.push(`${type}: ${error}`) });
    f.openTab();
    await settle();
    const names = f.sent.map((x) => x.method);
    expect(names).not.toContain("Runtime.runIfWaitingForDebugger");
    expect(f.sent.find((x) => x.method === "Target.closeTarget")?.params).toEqual({ targetId: "T1" });
    expect(failed).toEqual(["page: Chrome did not answer"]);
  });
});
