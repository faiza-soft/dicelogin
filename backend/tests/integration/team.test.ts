import { beforeAll, describe, expect, it } from "vitest";
import { as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, resetDb, type Session } from "./helpers.js";

describe.skipIf(!hasTestDb)("team roles and group access", () => {
  let owner: Session;
  let member: Session;
  let OWNER: string;
  let GA: string;
  let GB: string;
  let PA: string;
  let PB: string;
  let PN: string;
  let MID: string;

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
    PN = (await as(owner).post("/api/profiles", { ...baseProfile, name: "pNone" })).body.profile.id;
  });

  it("invites by email (case-insensitive); duplicates and the owner are refused", async () => {
    const res = await as(owner).post("/api/team/members", { email: "Member@Test.dev", role: "MEMBER", groupIds: [GA] });
    expect(res.status).toBe(201);
    MID = res.body.member.id;
    expect((await as(owner).post("/api/team/members", { email: "member@test.dev", role: "MEMBER" })).status).toBe(409);
    expect((await as(owner).post("/api/team/members", { email: "owner@test.dev", role: "MEMBER" })).status).toBe(400);
  });

  it("a pending invite gives no access until accepted", async () => {
    expect((await as(member, OWNER).get("/api/profiles")).status).toBe(403);
    const ctx = await as(member).get("/api/team/context");
    expect(ctx.body.invitations).toHaveLength(1);
    expect((await as(member).post(`/api/team/invitations/${MID}/accept`)).status).toBe(200);
    const after = await as(member, OWNER).get("/api/team/context");
    expect(after.body.workspace.role).toBe("MEMBER");
  });

  it("MEMBER: sees and opens only their groups, changes nothing", async () => {
    const m = as(member, OWNER);
    expect((await m.get("/api/profiles")).body.profiles.map((p: { name: string }) => p.name)).toEqual(["pA"]);
    expect((await m.get(`/api/profiles/${PB}`)).status).toBe(404); // not even that it exists
    expect((await m.get(`/api/profiles/${PN}`)).status).toBe(404);
    expect((await m.get(`/api/profiles/${PA}`)).status).toBe(200);
    expect((await m.patch(`/api/profiles/${PA}`, { ...baseProfile, name: "x", groupId: GA })).status).toBe(403);
    expect((await m.post("/api/profiles", { ...baseProfile, name: "x", groupId: GA })).status).toBe(403);
    expect((await m.delete(`/api/profiles/${PA}`)).status).toBe(403);
    expect((await m.get("/api/proxies")).status).toBe(403);
    expect((await m.get("/api/profiles/trash")).status).toBe(403);
    expect((await m.get("/api/team/members")).status).toBe(403);
    expect((await m.get("/api/audit")).status).toBe(403);
    expect((await m.get("/api/groups")).body.groups.map((g: { name: string }) => g.name)).toEqual(["A"]);
    expect((await m.post(`/api/profiles/${PA}/lock`, { deviceId: "member-pc-0001", deviceName: "MEMBER-PC" })).status).toBe(200);
    expect((await m.post(`/api/profiles/${PB}/lock`, { deviceId: "member-pc-0001", deviceName: "MEMBER-PC" })).status).toBe(404);
  });

  it("the owner sees who opened a profile", async () => {
    const list = await as(owner).get("/api/profiles");
    const lock = list.body.profiles.find((p: { id: string }) => p.id === PA).lock;
    expect(lock).toMatchObject({ deviceName: "MEMBER-PC", userEmail: "member@test.dev" });
  });

  it("MANAGER: creates and edits only inside their groups", async () => {
    expect((await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA] })).status).toBe(200);
    const m = as(member, OWNER);
    expect((await m.post("/api/profiles", { ...baseProfile, name: "byManager", groupId: GA })).status).toBe(201);
    expect((await m.post("/api/profiles", { ...baseProfile, name: "x", groupId: GB })).status).toBe(403);
    expect((await m.post("/api/profiles", { ...baseProfile, name: "x" })).status).toBe(403);
    expect((await m.patch(`/api/profiles/${PA}`, { ...baseProfile, name: "pA", groupId: GB })).status).toBe(403);
    expect((await m.post("/api/profiles/bulk-update", { ids: [PB], addTags: ["x"] })).status).toBe(404);
    expect((await m.get("/api/proxies")).status).toBe(200);
    expect((await m.post("/api/groups", { name: "nope" })).status).toBe(403);
  });

  it("ADMIN: sees everything, but only the owner manages admins", async () => {
    expect((await as(owner).patch(`/api/team/members/${MID}`, { role: "ADMIN", groupIds: [] })).status).toBe(200);
    const m = as(member, OWNER);
    const names = (await m.get("/api/profiles")).body.profiles.map((p: { name: string }) => p.name);
    expect(names).toEqual(expect.arrayContaining(["pA", "pB", "pNone"]));
    const addAdmin = await m.post("/api/team/members", { email: "x@test.dev", role: "ADMIN" });
    expect(addAdmin.status).toBe(403);
    expect(addAdmin.body.error.code).toBe("OWNER_ONLY");
    expect((await m.delete(`/api/team/members/${MID}`)).status).toBe(403);
    const other = await m.post("/api/team/members", { email: "x@test.dev", role: "MEMBER", groupIds: [GA] });
    expect(other.status).toBe(201);
    expect((await m.delete(`/api/team/members/${other.body.member.id}`)).status).toBe(200);
  });

  it("an unknown team id is refused, and context falls back to the user's own", async () => {
    expect((await as(member, "abcdefghij0123456789").get("/api/profiles")).status).toBe(403);
    expect((await as(member, "abcdefghij0123456789").get("/api/team/context")).body.fallback).toBe(true);
  });

  it("removing a member cuts access at once", async () => {
    expect((await as(owner).delete(`/api/team/members/${MID}`)).status).toBe(200);
    expect((await as(member, OWNER).get("/api/profiles")).status).toBe(403);
    // their own workspace is untouched and separate
    expect((await as(member).get("/api/profiles")).body.profiles).toEqual([]);
  });

  it("the same address can't be invited over and over (invite, remove, invite again …)", async () => {
    const invite = () => as(owner).post("/api/team/members", { email: "Spam@Test.dev", role: "MEMBER" });
    for (let i = 0; i < 3; i++) {
      const res = await invite();
      expect(res.status).toBe(201);
      // a refused duplicate sends no email, so it doesn't use up one of the three
      if (i === 0) expect((await invite()).status).toBe(409);
      expect((await as(owner).delete(`/api/team/members/${res.body.member.id}`)).status).toBe(200);
    }
    const res = await invite();
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("RATE_LIMITED");
    // another address is still fine
    expect((await as(owner).post("/api/team/members", { email: "other-person@test.dev", role: "MEMBER" })).status).toBe(201);
  });
});
