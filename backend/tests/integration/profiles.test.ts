import { beforeAll, describe, expect, it } from "vitest";
import { as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, resetDb, type Session } from "./helpers.js";

const PROXY = { setting: "custom", type: "http", host: "proxy.test.dev", port: 8080, username: "u", password: "PROXY-SECRET" };
const COOKIES = JSON.stringify([{ domain: ".example.com", name: "sid", value: "COOKIE-SECRET", path: "/" }]);
const pc1 = { deviceId: "pc1-aaaaaaaaaaaa", deviceName: "OFFICE-PC" };
const pc2 = { deviceId: "pc2-bbbbbbbbbbbb", deviceName: "HOME-LAPTOP" };

describe.skipIf(!hasTestDb)("profiles: secrets, locks, saved proxies, audit", () => {
  let s: Session;
  let P: string;

  beforeAll(async () => {
    await resetDb();
    await createUser("carol@test.dev");
    await givePlan("carol@test.dev"); // more than the Free plan's 5 profiles
    s = await login("carol@test.dev");
    P = (await as(s).post("/api/profiles", { ...baseProfile, name: "shop", proxy: PROXY, cookie: COOKIES })).body.profile.id;
  });

  it("stores the proxy password and cookies encrypted, not in plain text", async () => {
    const row = await prisma.profile.findUniqueOrThrow({ where: { id: P }, include: { proxy: true } });
    expect(row.cookie).toMatch(/^enc:v1:/);
    expect(row.cookie).not.toContain("COOKIE-SECRET");
    expect(row.proxy?.password).toMatch(/^enc:v1:/);
  });

  it("keeps secrets out of the profile list but returns them for the owner's edit form", async () => {
    const list = await as(s).get("/api/profiles");
    const raw = JSON.stringify(list.body);
    expect(raw).not.toContain("PROXY-SECRET");
    expect(raw).not.toContain("COOKIE-SECRET");
    const one = await as(s).get(`/api/profiles/${P}`);
    expect(one.body.profile.proxy.password).toBe("PROXY-SECRET");
    expect(JSON.parse(one.body.profile.cookie)[0].value).toBe("COOKIE-SECRET");
  });

  it("an edit without the cookie field keeps cookies; null removes them", async () => {
    await as(s).patch(`/api/profiles/${P}`, { ...baseProfile, name: "shop", proxy: PROXY });
    expect((await as(s).get(`/api/profiles/${P}`)).body.profile.cookie).not.toBeNull();
    await as(s).patch(`/api/profiles/${P}`, { ...baseProfile, name: "shop", proxy: PROXY, cookie: null });
    expect((await as(s).get(`/api/profiles/${P}`)).body.profile.cookie).toBeNull();
  });

  it("saves time zone, location and language modes; refuses an unknown time zone", async () => {
    const ok = await as(s).post("/api/profiles", {
      ...baseProfile,
      name: "Geo",
      fingerprint: { webrtc: "protect", language: "proxy", timezone: "custom", timezoneCustom: "Europe/Berlin", location: "block" },
    });
    expect(ok.status).toBe(201);
    const fp = await prisma.fingerprint.findUniqueOrThrow({ where: { profileId: ok.body.profile?.id ?? ok.body.id } });
    expect(fp).toMatchObject({ language: "proxy", timezone: "custom", timezoneCustom: "Europe/Berlin", location: "block" });

    const bad = await as(s).post("/api/profiles", {
      ...baseProfile,
      name: "Bad",
      fingerprint: { timezone: "custom", timezoneCustom: "Mars/Olympus" },
    });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("INVALID_TIMEZONE");
  });

  it("saves screen, CPU, Do Not Track, media and fonts; refuses bad values", async () => {
    const ok = await as(s).post("/api/profiles", {
      ...baseProfile,
      name: "Hardware",
      fingerprint: { screenResolution: "custom", customResolutionValue: "1600x900@1.25", cpuMode: "custom", cpuCore: "6", doNotTrack: "on", mediaDeviceEnabled: false, fonts: "standard" },
    });
    expect(ok.status).toBe(201);
    const fp = await prisma.fingerprint.findUniqueOrThrow({ where: { profileId: ok.body.profile.id } });
    expect(fp).toMatchObject({ screenResolution: "custom", customResolutionValue: "1600x900@1.25", cpuMode: "custom", cpuCore: "6", doNotTrack: "on", mediaDeviceEnabled: false, fonts: "standard" });
    expect((await as(s).post("/api/profiles", { ...baseProfile, fingerprint: { screenResolution: "custom", customResolutionValue: "big" } })).body.error.code).toBe("INVALID_RESOLUTION");
    expect((await as(s).post("/api/profiles", { ...baseProfile, fingerprint: { cpuMode: "custom", cpuCore: "7" } })).body.error.code).toBe("INVALID_CPU");
  });

  it("browser settings: saved, checked, kept when not sent, cleared with null, carried by templates", async () => {
    const prefs = {
      bookmarks: [
        { name: "Shop", url: "https://shop.example.com" },
        { name: "Mail", url: "https://mail.example.com", folder: "Work" },
      ],
      startup: "continue",
      homepage: "https://example.com",
      themeColor: "#1a73e8",
      downloadDir: "D:\\Downloads\\Shop",
      askWhereToSave: true,
      thirdPartyCookies: "block",
      savePasswords: false,
      translate: false,
      notifications: "block",
      popups: "block",
    };
    const res = await as(s).post("/api/profiles", { ...baseProfile, name: "Custom", browserPrefs: prefs });
    expect(res.status).toBe(201);
    const id = res.body.profile.id;
    expect((await as(s).get(`/api/profiles/${id}`)).body.profile.browserPrefs).toMatchObject({ ...prefs, bookmarks: [{ folder: "" }, { folder: "Work" }] });

    for (const bad of [
      { bookmarks: [{ name: "x", url: "javascript:alert(1)" }] },
      { themeColor: "red" },
      { downloadDir: "..\\..\\Windows" },
      { startup: "sometimes" },
      { unknownSetting: true },
    ]) {
      const r = await as(s).patch(`/api/profiles/${id}`, { ...baseProfile, name: "Custom", browserPrefs: bad });
      expect(r.status, JSON.stringify(bad)).toBe(400);
      expect(r.body.error.code).toBe("INVALID_BROWSER_PREFS");
    }

    // a macOS / Linux folder is fine too
    expect((await as(s).patch(`/api/profiles/${id}`, { ...baseProfile, name: "Custom", browserPrefs: { ...prefs, downloadDir: "/Users/me/Downloads" } })).status).toBe(200);

    await as(s).patch(`/api/profiles/${id}`, { ...baseProfile, name: "Custom" });
    expect((await as(s).get(`/api/profiles/${id}`)).body.profile.browserPrefs.homepage).toBe("https://example.com");

    const tpl = await as(s).post("/api/templates", { name: "Custom tpl", profileId: id });
    expect(tpl.status).toBe(201);
    expect(JSON.stringify(tpl.body)).toContain("mail.example.com");

    await as(s).patch(`/api/profiles/${id}`, { ...baseProfile, name: "Custom", browserPrefs: null });
    expect((await as(s).get(`/api/profiles/${id}`)).body.profile.browserPrefs).toBeNull();
  });

  it("extra protection: off unless set, gets its own seed, keeps it on save, a duplicate gets a new one", async () => {
    const plain = await as(s).post("/api/profiles", { ...baseProfile, name: "Plain" });
    expect((await as(s).get(`/api/profiles/${plain.body.profile.id}`)).body.profile.protection).toBeNull();

    const res = await as(s).post("/api/profiles", { ...baseProfile, name: "Guarded", protection: { enabled: true, webgl: "masked", deviceMemory: 8 } });
    expect(res.status).toBe(201);
    const id = res.body.profile.id;
    const p1 = (await as(s).get(`/api/profiles/${id}`)).body.profile.protection;
    expect(p1).toMatchObject({ enabled: true, canvas: true, webgl: "masked", deviceMemory: 8, battery: "real" });
    expect(p1.seed).toMatch(/^[0-9a-f]{32}$/);
    expect(p1).toMatchObject({ noise: 2, webglImage: false });

    // the form sends the settings back without the seed — it stays
    await as(s).patch(`/api/profiles/${id}`, { ...baseProfile, name: "Guarded", protection: { enabled: true, webgl: "real" } });
    const p2 = (await as(s).get(`/api/profiles/${id}`)).body.profile.protection;
    expect(p2.seed).toBe(p1.seed);
    expect(p2.webgl).toBe("real");
    expect(p2.noise).toBe(2);

    // a profile from before the second way of changing values stays with the first, whatever the form sends
    const { noise: _noise, ...before } = p2;
    void _noise;
    await prisma.profile.update({ where: { id }, data: { protection: before } });
    await as(s).patch(`/api/profiles/${id}`, { ...baseProfile, name: "Guarded", protection: { enabled: true, noise: 2 } });
    const old = (await as(s).get(`/api/profiles/${id}`)).body.profile.protection;
    expect(old).toMatchObject({ seed: p1.seed, noise: 1 });

    const copy = (await as(s).post(`/api/profiles/${id}/clone`, {})).body.created[0];
    const p3 = (await as(s).get(`/api/profiles/${copy.id}`)).body.profile.protection;
    expect(p3.enabled).toBe(true);
    expect(p3.seed).not.toBe(p1.seed);
    expect(p3.noise).toBe(2);

    expect((await as(s).patch(`/api/profiles/${id}`, { ...baseProfile, name: "Guarded", protection: { deviceMemory: 3 } })).body.error.code).toBe("INVALID_PROTECTION");
  });

  it("refuses junk cookies instead of silently dropping them", async () => {
    const res = await as(s).patch(`/api/profiles/${P}`, { ...baseProfile, name: "shop", cookie: "not cookies" });
    expect(res.status).toBe(400);
  });

  it("locks: another computer gets 409 with its name, force takes over, heartbeat reports the loss", async () => {
    expect((await as(s).post(`/api/profiles/${P}/lock`, pc1)).status).toBe(200);
    const blocked = await as(s).post(`/api/profiles/${P}/lock`, pc2);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.details.deviceName).toBe("OFFICE-PC");

    expect((await as(s).post(`/api/profiles/${P}/lock`, { ...pc2, force: true })).status).toBe(200);
    const hb = await as(s).post("/api/profiles/locks/heartbeat", { ...pc1, profileIds: [P] });
    expect(hb.body.lost).toEqual([P]);
  });

  it("can't delete a profile that is open on a computer, but can edit it", async () => {
    const del = await as(s).delete(`/api/profiles/${P}`);
    expect(del.status).toBe(409);
    expect(del.body.message).toContain("HOME-LAPTOP");
    expect((await as(s).patch(`/api/profiles/${P}`, { ...baseProfile, name: "shop" })).status).toBe(200);
    // pc1 no longer holds it — its unlock does nothing
    await as(s).post(`/api/profiles/${P}/unlock`, pc1);
    expect((await as(s).delete(`/api/profiles/${P}`)).status).toBe(409);
    await as(s).post(`/api/profiles/${P}/unlock`, pc2);
    expect((await as(s).delete(`/api/profiles/${P}`)).status).toBe(200);
    expect((await as(s).post("/api/profiles/trash/restore", { ids: [P] })).status).toBe(200);
  });

  it("saved proxy edits reach every profile using it; deleting leaves them a copy", async () => {
    const proxy = (await as(s).post("/api/proxies", { type: "http", host: "one.test.dev", port: 1000, username: "u", password: "p1" })).body.proxy;
    expect((await as(s).post(`/api/proxies/${proxy.id}/assign`, { profileIds: [P] })).body.assigned).toBe(1);
    await as(s).patch(`/api/proxies/${proxy.id}`, { type: "http", host: "two.test.dev", port: 2000, username: "u", password: "p2" });
    let p = (await as(s).get(`/api/profiles/${P}`)).body.profile.proxy;
    expect([p.host, p.port, p.password, p.setting]).toEqual(["two.test.dev", 2000, "p2", "saved"]);
    await as(s).post("/api/proxies/bulk-delete", { ids: [proxy.id] });
    p = (await as(s).get(`/api/profiles/${P}`)).body.profile.proxy;
    expect([p.host, p.setting, p.savedProxyId]).toEqual(["two.test.dev", "custom", null]);
  });

  it("imports a proxy list and reports bad lines", async () => {
    const res = await as(s).post("/api/proxies/import", { text: "1.2.3.4:80\nbad line\n5.6.7.8:81:u:p", type: "http" });
    expect(res.body.imported).toBe(2);
    expect(res.body.errors).toHaveLength(1);
  });

  it("imports SOCKS4 lines (socks4a:// is the same thing)", async () => {
    const res = await as(s).post("/api/proxies/import", { text: "socks4://9.9.9.1:1080\nsocks4a://9.9.9.2:1080", type: "http" });
    expect(res.body.imported).toBe(2);
    const rows = await prisma.savedProxy.findMany({ where: { host: { in: ["9.9.9.1", "9.9.9.2"] } } });
    expect(rows.map((r) => r.type)).toEqual(["socks4", "socks4"]);
  });

  it("backup proxies: only your own saved proxies are kept, and the edit form gets their passwords", async () => {
    const mine = (await as(s).post("/api/proxies", { type: "socks5", host: "backup.test.dev", port: 1080, username: "b", password: "BACKUP-PW" })).body.proxy;
    await createUser("mallory@test.dev");
    const m = await login("mallory@test.dev");
    const theirs = (await as(m).post("/api/proxies", { type: "http", host: "other.test.dev", port: 80 })).body.proxy;

    const created = await as(s).post("/api/profiles", { ...baseProfile, name: "with backups", proxy: PROXY, backupProxyIds: [mine.id, theirs.id, "nope"] });
    expect(created.status).toBe(201);
    const id = created.body.profile.id;
    const row = await prisma.profile.findUniqueOrThrow({ where: { id } });
    expect(row.backupProxyIds).toEqual([mine.id]);

    const one = (await as(s).get(`/api/profiles/${id}`)).body.profile;
    expect(one.backupProxies).toHaveLength(1);
    expect(one.backupProxies[0]).toMatchObject({ host: "backup.test.dev", type: "socks5", password: "BACKUP-PW" });
    expect(JSON.stringify((await as(s).get("/api/profiles")).body)).not.toContain("BACKUP-PW");

    // an edit without the field keeps them; [] clears them
    await as(s).patch(`/api/profiles/${id}`, { ...baseProfile, name: "with backups", proxy: PROXY });
    expect((await prisma.profile.findUniqueOrThrow({ where: { id } })).backupProxyIds).toEqual([mine.id]);
    await as(s).patch(`/api/profiles/${id}`, { ...baseProfile, name: "with backups", proxy: PROXY, backupProxyIds: [] });
    expect((await prisma.profile.findUniqueOrThrow({ where: { id } })).backupProxyIds).toEqual([]);
  });

  it("writes an audit trail without any secret values", async () => {
    // audit writes are fire-and-forget — give them a moment
    await new Promise((r) => setTimeout(r, 300));
    const res = await as(s).get("/api/audit");
    const actions = res.body.items.map((i: { action: string }) => i.action);
    expect(actions).toEqual(expect.arrayContaining(["profile.create", "profile.update", "profile.takeover", "profile.delete", "proxy.assign"]));
    const raw = JSON.stringify(res.body);
    for (const secret of ["PROXY-SECRET", "COOKIE-SECRET", "p1", "p2"]) expect(raw).not.toContain(`"${secret}"`);
  });
});
