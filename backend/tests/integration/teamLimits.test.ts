import { beforeAll, describe, expect, it } from "vitest";
import { as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, resetDb, type Session } from "./helpers.js";
import { ipAllowed, parseIpRule } from "../../src/middlewares/workspace.js";

describe("team address rules", () => {
  it("reads addresses and ranges, and refuses anything else", () => {
    expect(parseIpRule(" 203.0.113.7 ")).toBe("203.0.113.7");
    expect(parseIpRule("203.0.113.0/24")).toBe("203.0.113.0/24");
    expect(parseIpRule("2001:db8::/32")).toBe("2001:db8::/32");
    expect(parseIpRule("203.0.113.0/33")).toBeNull();
    expect(parseIpRule("203.0.113.0/24/1")).toBeNull();
    expect(parseIpRule("example.com")).toBeNull();
    expect(parseIpRule("1.2.3")).toBeNull();
  });

  it("matches an address, a range, and IPv4 written as IPv6", () => {
    expect(ipAllowed("1.2.3.4", [])).toBe(true);
    expect(ipAllowed("203.0.113.9", ["203.0.113.0/24"])).toBe(true);
    expect(ipAllowed("::ffff:203.0.113.9", ["203.0.113.0/24"])).toBe(true);
    expect(ipAllowed("203.0.114.9", ["203.0.113.0/24"])).toBe(false);
    expect(ipAllowed("2001:db8::5", ["2001:db8::/32"])).toBe(true);
    expect(ipAllowed("1.2.3.4", ["1.2.3.4"])).toBe(true);
    expect(ipAllowed(undefined, ["1.2.3.4"])).toBe(false);
  });
});

describe.skipIf(!hasTestDb)("team: a member's profile limit, and where members may sign in from", () => {
  let owner: Session;
  let member: Session;
  let OWNER: string;
  let GA: string;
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
    MID = (await as(owner).post("/api/team/members", { email: "member@test.dev", role: "MANAGER", groupIds: [GA] })).body.member.id;
    await as(member).post(`/api/team/invitations/${MID}/accept`);
  });

  it("a member makes profiles only up to their own limit", async () => {
    const set = await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA], profileLimit: 2 });
    expect(set.status).toBe(200);
    expect(set.body.member.profileLimit).toBe(2);
    const m = as(member, OWNER);
    const first = await m.post("/api/profiles", { ...baseProfile, name: "m1", groupId: GA });
    expect(first.status).toBe(201);
    // copies count too: two more don't fit (and none is made), one does
    const two = await m.post(`/api/profiles/${first.body.profile.id}/clone`, { count: 2 });
    expect(two.status).toBe(403);
    expect(two.body.error.code).toBe("MEMBER_PROFILE_LIMIT");
    const one = await m.post(`/api/profiles/${first.body.profile.id}/clone`, { count: 1 });
    expect(one.status).toBe(201);
    expect(one.body.created).toHaveLength(1);
    const over = await m.post("/api/profiles", { ...baseProfile, name: "m3", groupId: GA });
    expect(over.status).toBe(403);
    expect(over.body.error.code).toBe("MEMBER_PROFILE_LIMIT");
    // the owner isn't held to it
    expect((await as(owner).post("/api/profiles", { ...baseProfile, name: "o1", groupId: GA })).status).toBe(201);

    const members = (await as(owner).get("/api/team/members")).body.members;
    expect(members.find((x: { id: string }) => x.id === MID)).toMatchObject({ profileLimit: 2, profilesMade: 2 });

    // a profile in the trash frees a place
    expect((await as(owner).delete(`/api/profiles/${first.body.profile.id}`)).status).toBe(200);
    expect((await m.post("/api/profiles", { ...baseProfile, name: "m4", groupId: GA })).status).toBe(201);
  });

  it("changing the role keeps the limit; null removes it; 0 allows none", async () => {
    await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA] });
    expect((await prisma.teamMember.findUniqueOrThrow({ where: { id: MID } })).profileLimit).toBe(2);
    await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA], profileLimit: null });
    expect((await as(member, OWNER).post("/api/profiles", { ...baseProfile, name: "m5", groupId: GA })).status).toBe(201);
    await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA], profileLimit: 0 });
    const res = await as(member, OWNER).post("/api/profiles", { ...baseProfile, name: "m6", groupId: GA });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/hasn't allowed/);
    expect((await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA], profileLimit: -1 })).status).toBe(400);
  });

  it("only the owner sets the allowed addresses, and bad ones are refused", async () => {
    expect((await as(owner).put("/api/team/settings", { allowedIps: ["nope"] })).status).toBe(400);
    await as(owner).patch(`/api/team/members/${MID}`, { role: "ADMIN", groupIds: [] });
    const admin = as(member, OWNER);
    expect((await admin.get("/api/team/settings")).status).toBe(200);
    const res = await admin.put("/api/team/settings", { allowedIps: ["203.0.113.0/24"] });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("OWNER_ONLY");
    await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA] });
  });

  it("members can't use the team from other addresses; the owner always can", async () => {
    const set = await as(owner).put("/api/team/settings", { allowedIps: ["203.0.113.0/24", "203.0.113.5", ""] });
    expect(set.status).toBe(200);
    expect(set.body.allowedIps).toEqual(["203.0.113.0/24", "203.0.113.5"]);
    expect(typeof set.body.yourIp).toBe("string");

    const blocked = await as(member, OWNER).get("/api/profiles");
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe("TEAM_IP_NOT_ALLOWED");
    const ctx = (await as(member, OWNER).get("/api/team/context")).body;
    expect(ctx.fallback).toBe(true);
    expect(ctx.fallbackReason).toMatch(/approved internet addresses/);
    // the member's own workspace isn't affected, nor is the owner
    expect((await as(member).get("/api/profiles")).status).toBe(200);
    expect((await as(owner).get("/api/profiles")).status).toBe(200);

    // the address the tests come from
    const allow = await as(owner).put("/api/team/settings", { allowedIps: ["127.0.0.1", "::1"] });
    expect(allow.status).toBe(200);
    expect((await as(member, OWNER).get("/api/profiles")).status).toBe(200);
    await as(owner).put("/api/team/settings", { allowedIps: [] });
  });

  it("a member's limit counts the profiles that come back from the trash", async () => {
    await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA], profileLimit: null });
    const p = (await as(member, OWNER).post("/api/profiles", { ...baseProfile, name: "back", groupId: GA })).body.profile.id;
    expect((await as(owner).delete(`/api/profiles/${p}`)).status).toBe(200);
    const made = await prisma.profile.count({ where: { userId: OWNER, createdById: (await prisma.teamMember.findUniqueOrThrow({ where: { id: MID } })).userId, deletedAt: null } });
    await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA], profileLimit: made });
    const full = await as(owner).post("/api/profiles/trash/restore", { ids: [p] });
    expect(full.status).toBe(403);
    expect(full.body.error.code).toBe("MEMBER_PROFILE_LIMIT");
    expect(full.body.message).toMatch(/member@test\.dev/);
    await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA], profileLimit: made + 1 });
    expect((await as(owner).post("/api/profiles/trash/restore", { ids: [p] })).body.restored).toBe(1);
    await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA], profileLimit: null });
  });

  it("the owner can keep a member from deleting and from exporting", async () => {
    const m = as(member, OWNER);
    const p = (await m.post("/api/profiles", { ...baseProfile, name: "kept", groupId: GA })).body.profile.id;
    const set = await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA], canDelete: false, canExport: false });
    expect(set.body.member).toMatchObject({ canDelete: false, canExport: false });
    expect((await m.get("/api/team/context")).body.workspace).toMatchObject({ canDelete: false, canExport: false });

    expect((await m.delete(`/api/profiles/${p}`)).status).toBe(403);
    expect((await m.post("/api/profiles/bulk-delete", { ids: [p] })).status).toBe(403);
    expect((await m.post("/api/profiles/export", { ids: [p], withCookies: true })).status).toBe(403);
    expect((await m.post(`/api/profiles/${p}/cookies-event`, { action: "export", count: 1 })).status).toBe(403);
    expect((await m.post(`/api/profiles/${p}/cookies-event`, { action: "edit", count: 1 })).status).toBe(200);
    // changing the role keeps them; the owner isn't held to them
    await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA] });
    expect((await m.delete(`/api/profiles/${p}`)).status).toBe(403);
    expect((await as(owner).post("/api/profiles/export", { ids: [p], withCookies: false })).status).toBe(200);

    await as(owner).patch(`/api/team/members/${MID}`, { role: "MANAGER", groupIds: [GA], canDelete: true, canExport: true });
    expect((await m.post("/api/profiles/export", { ids: [p], withCookies: false })).status).toBe(200);
    expect((await m.delete(`/api/profiles/${p}`)).status).toBe(200);
  });
});
