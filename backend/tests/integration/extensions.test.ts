import { beforeAll, describe, expect, it } from "vitest";
import { as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, resetDb, type Session } from "./helpers.js";

const UBLOCK_LITE = "ddkjiahejlhfcafbddmgiahcphecmpfh";
const DARK_READER = "eimadpbcbfnmbkopoojfekhnkhdbieeh";

describe.skipIf(!hasTestDb)("extension center", () => {
  let owner: Session;
  let member: Session;
  let OWNER: string;
  let GA: string;
  let GB: string;
  let PA: string;
  let PB: string;
  let FX: string;

  beforeAll(async () => {
    await resetDb();
    await createUser("owner@test.dev");
    await givePlan("owner@test.dev");
    await createUser("member@test.dev");
    owner = await login("owner@test.dev");
    member = await login("member@test.dev");
    OWNER = (await prisma.user.findUniqueOrThrow({ where: { email: "owner@test.dev" } })).id;
    GA = (await as(owner).post("/api/groups", { name: "A" })).body.group.id;
    GB = (await as(owner).post("/api/groups", { name: "B" })).body.group.id;
    PA = (await as(owner).post("/api/profiles", { ...baseProfile, name: "pA", groupId: GA })).body.profile.id;
    PB = (await as(owner).post("/api/profiles", { ...baseProfile, name: "pB", groupId: GB })).body.profile.id;
    FX = (await as(owner).post("/api/profiles", { ...baseProfile, browser: { type: "firefox", version: 160, versionMode: "auto" }, name: "fx", groupId: GA })).body.profile.id;
  });

  it("adds extensions; rejects bad store ids and duplicates", async () => {
    expect((await as(owner).post("/api/extensions", { engine: "chromium", storeId: UBLOCK_LITE, name: "uBlock Origin Lite" })).status).toBe(201);
    expect((await as(owner).post("/api/extensions", { engine: "chromium", storeId: DARK_READER, name: "Dark Reader", allGroups: false, groupIds: [GB] })).status).toBe(201);
    expect((await as(owner).post("/api/extensions", { engine: "firefox", storeId: "ublock-origin", name: "uBlock Origin" })).status).toBe(201);
    expect((await as(owner).post("/api/extensions", { engine: "chromium", storeId: "not-an-id", name: "x" })).status).toBe(400);
    expect((await as(owner).post("/api/extensions", { engine: "chromium", storeId: UBLOCK_LITE, name: "again" })).status).toBe(409);
  });

  it("gives each profile only the extensions for its browser and group", async () => {
    const a = (await as(owner).get(`/api/profiles/${PA}`)).body.profile.extensions.map((e: { storeId: string }) => e.storeId);
    const b = (await as(owner).get(`/api/profiles/${PB}`)).body.profile.extensions.map((e: { storeId: string }) => e.storeId).sort();
    const f = (await as(owner).get(`/api/profiles/${FX}`)).body.profile.extensions.map((e: { storeId: string }) => e.storeId);
    expect(a).toEqual([UBLOCK_LITE]);
    expect(b).toEqual([DARK_READER, UBLOCK_LITE].sort());
    expect(f).toEqual(["ublock-origin"]);
  });

  it("a turned-off extension is not installed", async () => {
    const list = (await as(owner).get("/api/extensions")).body.extensions;
    const ub = list.find((e: { storeId: string }) => e.storeId === UBLOCK_LITE);
    expect((await as(owner).patch(`/api/extensions/${ub.id}`, { enabled: false })).status).toBe(200);
    expect((await as(owner).get(`/api/profiles/${PA}`)).body.profile.extensions).toEqual([]);
    await as(owner).patch(`/api/extensions/${ub.id}`, { enabled: true });
  });

  it("team members can see the list but only owner / admin change it", async () => {
    const inv = await as(owner).post("/api/team/members", { email: "member@test.dev", role: "MANAGER", groupIds: [GA] });
    await as(member).post(`/api/team/invitations/${inv.body.member.id}/accept`);
    const m = as(member, OWNER);
    expect((await m.get("/api/extensions")).status).toBe(200);
    expect((await m.post("/api/extensions", { engine: "chromium", storeId: "a".repeat(32), name: "x" })).status).toBe(403);
    const id = (await m.get("/api/extensions")).body.extensions[0].id;
    expect((await m.delete(`/api/extensions/${id}`)).status).toBe(403);
    // and the member's launch of their own-group profile carries the extension
    expect((await m.get(`/api/profiles/${PA}`)).body.profile.extensions.length).toBe(1);
  });

  it("removing an extension is recorded in the audit log", async () => {
    const id = (await as(owner).get("/api/extensions")).body.extensions[0].id;
    expect((await as(owner).delete(`/api/extensions/${id}`)).status).toBe(200);
    await new Promise((r) => setTimeout(r, 300));
    const actions = (await as(owner).get("/api/audit?category=extension")).body.items.map((i: { action: string }) => i.action);
    expect(actions).toEqual(expect.arrayContaining(["extension.add", "extension.update", "extension.remove"]));
  });
});
