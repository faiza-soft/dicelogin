import { beforeAll, describe, expect, it } from "vitest";
import { as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, resetDb, setLaunchPromo, type Session } from "./helpers.js";
import { nameFor } from "../../src/modules/profile/copy.service.js";

describe("name patterns", () => {
  it("numbers profiles", () => {
    expect(nameFor("Shop {n}", 7, "x", 2)).toBe("Shop 07");
    expect(nameFor("{name} - {n}", 3, "Base", 1)).toBe("Base - 3");
    expect(nameFor("Plain", 2, "x", 1)).toBe("Plain 2");
  });
});

describe.skipIf(!hasTestDb)("duplicate, templates, create many, edit many", () => {
  let owner: Session;
  let sourceId = "";

  beforeAll(async () => {
    await resetDb();
    await createUser("copy@test.dev");
    await givePlan("copy@test.dev", "team");
    owner = await login("copy@test.dev");
    const res = await as(owner).post("/api/profiles", {
      ...baseProfile,
      name: "Source",
      tags: ["shop"],
      cookie: JSON.stringify([{ name: "sid", value: "1", domain: "example.com", path: "/" }]),
      proxy: { setting: "custom", type: "socks5", host: "10.0.0.1", port: 1080, username: "u", password: "secret" },
      platforms: [{ platformKey: "example.com", username: "me", password: "pw" }],
      tabs: ["https://example.com/a"],
      fingerprint: { webrtc: "protect", timezone: "custom", timezoneCustom: "Europe/Berlin", location: "block", language: "proxy" },
      clearOnClose: "cache",
    });
    sourceId = res.body.profile.id;
  });

  it("duplicates settings, passwords and proxy — cookies only when asked", async () => {
    const res = await as(owner).post(`/api/profiles/${sourceId}/clone`, { count: 2 });
    expect(res.status).toBe(201);
    expect(res.body.created.map((c: { name: string }) => c.name)).toEqual(["Source (copy 1)", "Source (copy 2)"]);
    const copy = await as(owner).get(`/api/profiles/${res.body.created[0].id}`);
    const p = copy.body.profile;
    expect(p.proxy).toMatchObject({ host: "10.0.0.1", username: "u", password: "secret" });
    expect(p.platforms[0]).toMatchObject({ platformKey: "example.com", password: "pw" });
    expect(p.fingerprint).toMatchObject({ timezone: "custom", timezoneCustom: "Europe/Berlin", location: "block", language: "proxy" });
    expect(p.clearOnClose).toBe("cache");
    expect(p.cookie).toBeNull();

    const withCookies = await as(owner).post(`/api/profiles/${sourceId}/clone`, { withCookies: true });
    const c2 = await as(owner).get(`/api/profiles/${withCookies.body.created[0].id}`);
    expect(c2.body.profile.cookie).toContain("sid");
  });

  it("templates keep settings but no secrets", async () => {
    const t = await as(owner).post("/api/templates", { name: "Berlin shop", profileId: sourceId });
    expect(t.status).toBe(201);
    const s = JSON.stringify(t.body.template.settings);
    expect(s).not.toContain("secret");
    expect(s).not.toContain('"pw"');
    expect(s).not.toContain("sid");
    expect(t.body.template.settings.proxy).toBeNull();
    expect((await as(owner).post("/api/templates", { name: "Berlin shop", profileId: sourceId })).status).toBe(409);
    expect((await as(owner).get("/api/templates")).body.templates).toHaveLength(1);
  });

  it("creates many from a template with one proxy each", async () => {
    const templateId = (await prisma.profileTemplate.findFirstOrThrow()).id;
    const res = await as(owner).post("/api/profiles/bulk-create", {
      templateId,
      count: 3,
      namePattern: "DE {n}",
      proxies: { mode: "list", list: "1.1.1.1:8080:a:b\nsocks5://c:d@2.2.2.2:1080" },
    });
    expect(res.status).toBe(201);
    expect(res.body.created.map((c: { name: string }) => c.name)).toEqual(["DE 1", "DE 2", "DE 3"]);
    const hosts = await Promise.all(
      res.body.created.map(async (c: { id: string }) => (await as(owner).get(`/api/profiles/${c.id}`)).body.profile.proxy.host),
    );
    expect(hosts).toEqual(["1.1.1.1", "2.2.2.2", "1.1.1.1"]);
  });

  it("refuses a batch over the plan limit", async () => {
    await setLaunchPromo(false);
    await givePlan("copy@test.dev", "solo");
    try {
      const res = await as(owner).post("/api/profiles/bulk-create", {
        settings: { ...baseProfile },
        count: 400,
        namePattern: "Too many {n}",
        proxies: { mode: "none" },
      });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("PLAN_LIMIT_PROFILES");
    } finally {
      await givePlan("copy@test.dev", "team");
      await setLaunchPromo(true);
    }
  });

  it("edits many at once — only the fields sent", async () => {
    const ids = (await prisma.profile.findMany({ where: { name: { startsWith: "DE " } }, select: { id: true } })).map((p) => p.id);
    const res = await as(owner).post("/api/profiles/bulk-edit", {
      ids,
      fingerprint: { timezone: "custom", timezoneCustom: "Asia/Tokyo" },
      tabs: { mode: "append", urls: ["https://example.org", "javascript:alert(1)"] },
      remark: { mode: "append", text: "checked" },
      proxy: { mode: "none" },
      clearOnClose: "cookies",
    });
    expect(res.status).toBe(200);
    const p = (await as(owner).get(`/api/profiles/${ids[0]}`)).body.profile;
    expect(p.fingerprint).toMatchObject({ timezone: "custom", timezoneCustom: "Asia/Tokyo", location: "block" });
    expect(p.tabs.map((t: { url: string }) => t.url)).toEqual(["https://example.com/a", "https://example.org"]);
    expect(p.remark).toContain("checked");
    expect(p.proxy).toBeNull();
    expect(p.clearOnClose).toBe("cookies");

    const bad = await as(owner).post("/api/profiles/bulk-edit", { ids, fingerprint: { timezone: "custom", timezoneCustom: "Mars/X" } });
    expect(bad.status).toBe(400);
  });

  it("turns extra protection on and off for many: own seed each, choices kept, DiceFox left alone", async () => {
    const make = async (name: string, more: object = {}) => (await as(owner).post("/api/profiles", { ...baseProfile, name, ...more })).body.profile.id as string;
    const never = await make("Prot never");
    const chosen = await make("Prot chosen", { protection: { enabled: false, webgl: "masked" } });
    const fox = await make("Prot fox", { browser: { type: "firefox", version: 160 } });
    const ids = [never, chosen, fox];
    const read = async (id: string) => (await as(owner).get(`/api/profiles/${id}`)).body.profile.protection;

    expect((await as(owner).post("/api/profiles/bulk-edit", { ids, protection: true })).status).toBe(200);
    const [a, b] = [await read(never), await read(chosen)];
    expect(a).toMatchObject({ enabled: true, canvas: true, webglImage: false, webgl: "real", noise: 2 });
    expect(b).toMatchObject({ enabled: true, webgl: "masked" });
    expect(a.seed).not.toBe(b.seed);
    expect(await read(fox)).toBeNull();

    await as(owner).post("/api/profiles/bulk-edit", { ids, protection: false });
    expect(await read(never)).toEqual({ ...a, enabled: false });
    expect(await read(fox)).toBeNull();
    await as(owner).post("/api/profiles/bulk-edit", { ids, protection: true });
    expect(await read(never)).toEqual(a);

    expect((await as(owner).post("/api/profiles/bulk-edit", { ids, protection: "yes" })).status).toBe(400);
  });

  it("records cookie exports in the audit log", async () => {
    await as(owner).post(`/api/profiles/${sourceId}/cookies-event`, { action: "export", count: 12, format: "json" });
    // audit writes are fire-and-forget
    await new Promise((r) => setTimeout(r, 300));
    const row = await prisma.auditLog.findFirst({ where: { action: "profile.cookies-export" } });
    expect(row?.targetName).toBe("Source");
  });
it("keeps a settings history and can restore an older version (secrets included, cookies untouched)", async () => {
    await as(owner).patch(`/api/profiles/${sourceId}`, { ...baseProfile, name: "Source v2", remark: "changed", tabs: [], proxy: null });
    const list = await as(owner).get(`/api/profiles/${sourceId}/revisions`);
    expect(list.status).toBe(200);
    expect(list.body.revisions[0].changed).toEqual(expect.arrayContaining(["Name", "Notes", "Proxy", "Start pages"]));
    const stored = await prisma.profileRevision.findFirstOrThrow({ where: { profileId: sourceId } });
    expect(stored.settings).not.toContain("secret");

    const r = await as(owner).post(`/api/profiles/${sourceId}/revisions/${list.body.revisions[0].id}/restore`);
    expect(r.status).toBe(200);
    const p = (await as(owner).get(`/api/profiles/${sourceId}`)).body.profile;
    expect(p.name).toBe("Source");
    expect(p.proxy).toMatchObject({ host: "10.0.0.1", password: "secret" });
    expect(p.cookie).toContain("sid");
  });

  it("exports profiles with a plain proxy copy and no group", async () => {
    const res = await as(owner).post("/api/profiles/export", { ids: [sourceId], withCookies: true });
    expect(res.status).toBe(200);
    expect(res.body.profiles[0]).toMatchObject({ name: "Source", proxy: { host: "10.0.0.1", password: "secret" } });
    expect(res.body.profiles[0].groupId).toBeUndefined();
    expect(res.body.profiles[0].cookie).toContain("sid");
  });
});

