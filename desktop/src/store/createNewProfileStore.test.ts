import { describe, expect, it } from "vitest";
import { ENGINES } from "@/constants/engines";
import { buildUA, normalizeSite, parseProxy, versionFromUA } from "./createNewProfileStore";

describe("parseProxy (New profile → Quick paste)", () => {
  it.each([
    ["socks5://user:pass@203.0.113.10:1080", { type: "socks5", host: "203.0.113.10", port: "1080", user: "user", pass: "pass" }],
    ["socks4://1.2.3.4:1080", { type: "socks4", host: "1.2.3.4", port: "1080", user: "", pass: "" }],
    ["socks4a://1.2.3.4:1080", { type: "socks4", host: "1.2.3.4", port: "1080", user: "", pass: "" }],
    ["http://host.example.com:8080",{ type: "http", host: "host.example.com", port: "8080", user: "", pass: "" }],
    ["1.2.3.4:3128", { type: undefined, host: "1.2.3.4", port: "3128", user: "", pass: "" }],
    ["1.2.3.4:3128:alice:secret", { type: undefined, host: "1.2.3.4", port: "3128", user: "alice", pass: "secret" }],
    ["bob:pw@1.2.3.4:3128", { type: undefined, host: "1.2.3.4", port: "3128", user: "bob", pass: "pw" }],
  ])("%s", (line, want) => {
    expect(parseProxy(line)).toEqual(want);
  });

  it("keeps a password that contains ':' in host:port:user:pass", () => {
    expect(parseProxy("1.2.3.4:3128:alice:p:a:ss")?.pass).toBe("p:a:ss");
  });

  it("does not throw on a broken %-escape while the user is still typing", () => {
    expect(() => parseProxy("us%er:p%ZZ@1.2.3.4:80")).not.toThrow();
    expect(parseProxy("us%er:p%ZZ@1.2.3.4:80")).toMatchObject({ user: "us%er", pass: "p%ZZ" });
  });

  it.each(["", "   ", "just-text", "1.2.3.4", "1.2.3.4:99999", "1.2.3.4:abc"])("returns null for %j", (line) => {
    expect(parseProxy(line)).toBeNull();
  });
});

describe("buildUA", () => {
  it("builds a desktop Chrome UA with the chosen version", () => {
    const ua = buildUA("chromium", "windows", "145");
    expect(ua).toMatch(/^Mozilla\/5\.0 \(Windows NT 10\.0; Win64; x64\) AppleWebKit\/537\.36 .*Chrome\/145\.0\.0\.0 Safari\/537\.36$/);
    expect(versionFromUA(ua)).toBe(145);
  });

  it("builds a Firefox UA whose rv matches the version", () => {
    const ua = buildUA("firefox", "mac", "160");
    expect(ua).toBe("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7; rv:160.0) Gecko/20100101 Firefox/160.0");
  });

  it("uses the mobile forms on Android and iOS", () => {
    expect(buildUA("chromium", "android", "146")).toContain("Mobile Safari");
    expect(buildUA("chromium", "ios", "146")).toContain("CriOS/146");
    expect(versionFromUA(buildUA("firefox", "ios", "160"))).toBe(160);
  });

  it("auto picks one of the listed versions", () => {
    for (let i = 0; i < 20; i++) expect(ENGINES.chromium.versions).toContain(versionFromUA(buildUA("chromium", "windows", "auto")));
  });
});

describe("normalizeSite", () => {
  it.each([
    ["Facebook.com/login", "facebook.com"],
    ["https://www.Example.com/a?b#c", "example.com"],
    ["  mail.google.com  ", "mail.google.com"],
  ])("%s → %s", (input, want) => {
    expect(normalizeSite(input)).toBe(want);
  });
});

describe("browser customization in the payload", () => {
  it("sends null when nothing was changed, the settings when something was", async () => {
    const { buildPayload, defaultFormState, DEFAULT_BROWSER_PREFS } = await import("./createNewProfileStore");
    const base = { ...defaultFormState(), browserPrefs: DEFAULT_BROWSER_PREFS, userAgent: "Mozilla/5.0 Chrome/146.0.0.0" };
    expect(buildPayload(base).browserPrefs).toBeNull();
    const changed = { ...base, browserPrefs: { ...DEFAULT_BROWSER_PREFS, popups: "allow" as const } };
    expect(buildPayload(changed).browserPrefs).toMatchObject({ popups: "allow", startup: "pages" });
  });
});

describe("a new profile's bookmarks", () => {
  it("starts with the popular sites on the bookmarks bar", async () => {
    const { buildPayload, defaultFormState, POPULAR_BOOKMARKS } = await import("./createNewProfileStore");
    const sent = buildPayload({ ...defaultFormState(), userAgent: "Mozilla/5.0 Chrome/146.0.0.0" }).browserPrefs as { bookmarks: { name: string }[] };
    expect(sent.bookmarks.map((b) => b.name)).toEqual(POPULAR_BOOKMARKS.map((b) => b.name));
    expect(sent.bookmarks.map((b) => b.name)).toContain("Facebook");
  });
});

describe("extra protection in the payload", () => {
  it("new DiceCore profiles start with it on, DiceFox ones don't until someone chooses it", async () => {
    const { buildPayload, defaultFormState } = await import("./createNewProfileStore");
    const base = { ...defaultFormState(), userAgent: "Mozilla/5.0 Chrome/146.0.0.0" };
    expect(buildPayload(base).protection).toMatchObject({ enabled: true, canvas: true, audio: true, webglImage: false, webgl: "real" });
    expect(buildPayload({ ...base, engine: "firefox" }).protection).toBeNull();
    expect(buildPayload({ ...base, engine: "firefox", protectionAuto: false }).protection).toMatchObject({ enabled: true });
    expect(buildPayload({ ...base, protection: { ...base.protection, enabled: false }, protectionAuto: false }).protection).toBeNull();
  });

  it("a saved profile and a template without it stay without it", async () => {
    const { buildPayload, useProfileStore } = await import("./createNewProfileStore");
    const s = useProfileStore.getState();
    s.applyTemplate({ userAgent: "Mozilla/5.0 Chrome/146.0.0.0" } as Parameters<typeof s.applyTemplate>[0]);
    expect(buildPayload(useProfileStore.getState()).protection).toBeNull();
    s.loadProfile({ id: "p1", name: "Old", browserType: "chromium", browserVersion: 146, os: "windows", userAgent: "Mozilla/5.0 Chrome/146.0.0.0", platforms: [], tabs: [], protection: null } as unknown as Parameters<typeof s.loadProfile>[0]);
    expect(buildPayload(useProfileStore.getState()).protection).toBeNull();
  });

  it("sends nothing while it's off; keeps sending once a profile had it", async () => {
    const { buildPayload, defaultFormState, DEFAULT_PROTECTION } = await import("./createNewProfileStore");
    const base = { ...defaultFormState(), userAgent: "Mozilla/5.0 Chrome/146.0.0.0", protection: DEFAULT_PROTECTION, protectionAuto: false };
    expect(buildPayload(base).protection).toBeNull();
    expect(buildPayload({ ...base, protection: { ...DEFAULT_PROTECTION, enabled: true } }).protection).toMatchObject({ enabled: true, canvas: true });
    // turned off later: still sent (enabled false), so the profile keeps its seed if it's turned on again
    expect(buildPayload({ ...base, protectionSaved: true }).protection).toMatchObject({ enabled: false });
  });
});

describe("a proxy line pasted into the Server box", () => {
  it("splits host:port:user:pass (usernames with dashes and region settings)", async () => {
    const { splitProxyLine } = await import("./createNewProfileStore");
    expect(splitProxyLine("gw.example-proxy.net:10000:USER123456-zone-custom-region-US-st-Delaware-city-Newark:ab12cd")).toEqual({
      host: "gw.example-proxy.net",
      port: "10000",
      user: "USER123456-zone-custom-region-US-st-Delaware-city-Newark",
      pass: "ab12cd",
    });
    expect(splitProxyLine("socks5://u:p@1.2.3.4:1080")).toMatchObject({ type: "socks5", host: "1.2.3.4", port: "1080", user: "u", pass: "p" });
  });
  it("leaves a plain host name (or a half-typed one) alone", async () => {
    const { splitProxyLine } = await import("./createNewProfileStore");
    expect(splitProxyLine("gw.example-proxy.net")).toBeNull();
    expect(splitProxyLine("gw.example-proxy.net:")).toBeNull();
    expect(splitProxyLine("gw.example-proxy.net:99999")).toBeNull();
  });
});
