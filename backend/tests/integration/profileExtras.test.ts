import { beforeAll, describe, expect, it } from "vitest";
import { app, as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, request, resetDb, setLaunchPromo, type Session } from "./helpers.js";
import { sweepQuickProfiles } from "../../src/modules/profile/quick.service.js";

const PC1 = { deviceId: "pc1-aaaaaaaaaaaa", deviceName: "OFFICE-PC" };
const PC2 = { deviceId: "pc2-bbbbbbbbbbbb", deviceName: "HOME-LAPTOP" };
type Row = { id: string; name: string; favorite: boolean; quick: boolean; status: { name: string } | null };

describe.skipIf(!hasTestDb)("profile status, stars, quick profiles, Cookie Robot", () => {
  let owner: Session;
  let manager: Session;
  let stranger: Session;
  let OWNER = "";
  let G = "";
  let P1 = "";
  let P2 = "";
  const profiles = async (s: Session, ws?: string) => (await as(s, ws).get("/api/profiles")).body.profiles as Row[];

  beforeAll(async () => {
    await resetDb();
    for (const n of ["owner", "manager", "stranger"]) await createUser(`${n}@test.dev`);
    await givePlan("owner@test.dev");
    owner = await login("owner@test.dev");
    manager = await login("manager@test.dev");
    stranger = await login("stranger@test.dev");
    OWNER = (await prisma.user.findUniqueOrThrow({ where: { email: "owner@test.dev" } })).id;
    G = (await as(owner).post("/api/groups", { name: "Shops" })).body.group.id;
    P1 = (await as(owner).post("/api/profiles", { ...baseProfile, name: "Shop 1", groupId: G })).body.profile.id;
    P2 = (await as(owner).post("/api/profiles", { ...baseProfile, name: "Private" })).body.profile.id;
    const MID = (await as(owner).post("/api/team/members", { email: "manager@test.dev", role: "MANAGER", groupIds: [G] })).body.member.id;
    await as(manager).post(`/api/team/invitations/${MID}/accept`);
  });

  // ─── Status ───
  it("starts with four statuses, made once even when asked twice at the same time", async () => {
    const [a, b] = await Promise.all([as(owner).get("/api/statuses"), as(owner).get("/api/statuses")]);
    expect(a.body.statuses.map((s: Row) => s.name)).toEqual(["New", "Active", "Warm-up", "Banned"]);
    expect(b.body.statuses).toHaveLength(4);
  });

  it("sets, clears and keeps a profile's status; an edit leaves it alone", async () => {
    const { statuses } = (await as(owner).get("/api/statuses")).body;
    const banned = statuses.find((s: Row) => s.name === "Banned").id;
    expect((await as(owner).post("/api/profiles/bulk-update", { ids: [P1, P2], statusId: banned })).body.updated).toBe(2);
    await as(owner).patch(`/api/profiles/${P1}`, { name: "Shop one" });
    await as(owner).post("/api/profiles/bulk-update", { ids: [P1], addTags: ["x"] });
    await as(owner).post("/api/profiles/bulk-update", { ids: [P2], statusId: null });
    const list = await profiles(owner);
    expect(list.find((p) => p.id === P1)?.status?.name).toBe("Banned");
    expect(list.find((p) => p.id === P2)?.status).toBeNull();
  });

  it("own statuses: unique names, only owner and admins change the list, another account's can't be used", async () => {
    const mine = await as(owner).post("/api/statuses", { name: "On hold", color: "violet" });
    expect(mine.status).toBe(201);
    expect((await as(owner).post("/api/statuses", { name: "On hold" })).status).toBe(409);
    expect((await as(manager, OWNER).post("/api/statuses", { name: "Mine" })).status).toBe(403);
    expect((await as(manager, OWNER).get("/api/statuses")).body.statuses).toHaveLength(5);
    const theirs = (await as(stranger).get("/api/statuses")).body.statuses[0].id;
    expect((await as(owner).post("/api/profiles/bulk-update", { ids: [P1], statusId: theirs })).status).toBe(404);
    expect((await as(owner).delete(`/api/statuses/${theirs}`)).status).toBe(404);
  });

  it("deleting a status keeps its profiles, and deleted starting statuses don't come back", async () => {
    const { statuses } = (await as(owner).get("/api/statuses")).body;
    for (const s of statuses) await as(owner).delete(`/api/statuses/${s.id}`);
    expect((await as(owner).get("/api/statuses")).body.statuses).toEqual([]);
    expect((await profiles(owner)).find((p) => p.id === P1)?.status).toBeNull();
  });

  // ─── Stars ───
  it("a star is one person's own, and only on profiles they can see", async () => {
    expect((await as(owner).put(`/api/profiles/${P1}/favorite`, { favorite: true })).status).toBe(200);
    expect((await as(owner).put(`/api/profiles/${P1}/favorite`, { favorite: true })).status).toBe(200);
    expect((await profiles(owner)).find((p) => p.id === P1)?.favorite).toBe(true);
    expect((await profiles(manager, OWNER)).find((p) => p.id === P1)?.favorite).toBe(false);
    expect((await as(manager, OWNER).put(`/api/profiles/${P2}/favorite`, { favorite: true })).status).toBe(404);
    await as(owner).put(`/api/profiles/${P1}/favorite`, { favorite: false });
    expect((await profiles(owner)).find((p) => p.id === P1)?.favorite).toBe(false);
  });

  // ─── Quick profiles ───
  it("a quick profile uses no number, clears itself and is deleted for good, not to the trash", async () => {
    const before = (await prisma.user.findUniqueOrThrow({ where: { id: OWNER } })).profileCounter;
    const res = await as(owner).post("/api/profiles/quick", { ...PC1, os: "mac", url: "https://example.com" });
    expect(res.status).toBe(201);
    const id = res.body.profile.id;
    const full = (await as(owner).get(`/api/profiles/${id}`)).body.profile;
    expect(full).toMatchObject({ quick: true, number: 0, os: "mac", clearOnClose: "all", cloudSync: false });
    expect(full.fingerprint).toMatchObject({ webrtc: "protect", timezone: "proxy", location: "proxy" });
    expect(full.tabs[0].url).toBe("https://example.com");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: OWNER } })).profileCounter).toBe(before);

    // another computer can't delete it; nor can an ordinary profile be deleted this way
    expect((await as(owner).post("/api/profiles/quick/discard", { deviceId: PC2.deviceId, ids: [id] })).body.deleted).toBe(0);
    expect((await as(owner).post("/api/profiles/quick/discard", { deviceId: PC1.deviceId, ids: [id, P1] })).body.deleted).toBe(1);
    expect(await prisma.profile.findUnique({ where: { id } })).toBeNull();
    expect((await as(owner).get("/api/profiles/trash")).body.profiles).toEqual([]);
    expect(await prisma.profile.findUnique({ where: { id: P1 } })).not.toBeNull();
  });

  it("after a crash the computer deletes the ones that aren't open any more", async () => {
    const make = async () => (await as(owner).post("/api/profiles/quick", PC1)).body.profile.id as string;
    const [open, left] = [await make(), await make()];
    expect((await as(owner).post("/api/profiles/quick/discard", { deviceId: PC1.deviceId, keep: [open] })).body.deleted).toBe(1);
    expect(await prisma.profile.findUnique({ where: { id: left } })).toBeNull();
    expect((await as(owner).post("/api/profiles/quick/discard", { deviceId: PC1.deviceId })).status).toBe(400);

    // never closed properly: gone a day later, unless it's still open
    await prisma.profile.updateMany({ where: { id: { in: [open, P1] } }, data: { createdAt: new Date(Date.now() - 2 * 86400_000) } });
    await as(owner).post(`/api/profiles/${open}/lock`, PC1);
    expect(await sweepQuickProfiles()).toBe(0);
    await as(owner).post(`/api/profiles/${open}/unlock`, PC1);
    expect(await sweepQuickProfiles()).toBe(1);
    expect(await prisma.profile.findUnique({ where: { id: P1 } })).not.toBeNull();
  });

  it("a manager's quick profile goes into their own group; only the app makes them; the plan's limit counts", async () => {
    const res = await as(manager, OWNER).post("/api/profiles/quick", PC2);
    expect(res.status).toBe(201);
    expect((await prisma.profile.findUniqueOrThrow({ where: { id: res.body.profile.id } })).groupId).toBe(G);
    const web = await request(app).post("/api/profiles/quick").set("Authorization", `Bearer ${owner.accessToken}`).send(PC1);
    expect(web.status).toBe(403);
    expect((await as(owner).post("/api/profiles/quick", { ...PC1, url: "file:///c:/windows" })).status).toBe(400);

    await setLaunchPromo(false);
    try {
      const { profileLimit } = await prisma.plan.findUniqueOrThrow({ where: { id: "free" } });
      for (let i = 0; i < profileLimit; i++) expect((await as(stranger).post("/api/profiles", { ...baseProfile, name: `S${i}` })).status).toBe(201);
      expect((await as(stranger).post("/api/profiles/quick", PC1)).status).toBe(403);
    } finally {
      await setLaunchPromo(true);
    }
  });

  // ─── Cookie Robot ───
  it("Cookie Robot needs web addresses, and only an app that knows it gets the task", async () => {
    const start = (params: object) => as(owner).post("/api/runs", { kind: "cookies", profileIds: [P1], params });
    expect((await start({})).body.error.code).toBe("NO_SITES");
    expect((await start({ sites: ["javascript:alert(1)"] })).status).toBe(400);
    expect((await start({ sites: ["https://example.com"], minSeconds: 30, maxSeconds: 10 })).status).toBe(400);
    expect((await start({ sites: ["https://example.com"], pagesPerSite: 2 })).status).toBe(201);
    expect((await as(owner).post("/api/tasks/claim", { ...PC1, limit: 5 })).body.tasks).toEqual([]);
    const { tasks } = (await as(owner).post("/api/tasks/claim", { ...PC1, limit: 5, kinds: ["open", "cookies"] })).body;
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ kind: "cookies", params: { sites: ["https://example.com"], pagesPerSite: 2 } });
  });

  it("Cookie Robot can be scheduled", async () => {
    const s = { name: "Cookies", profileIds: [P1], action: "cookies", times: ["09:00"], ...PC1 };
    expect((await as(owner).post("/api/schedules", s)).body.error.code).toBe("NO_SITES");
    expect((await as(owner).post("/api/schedules", { ...s, params: { sites: ["https://example.com"] } })).status).toBe(201);
  });
});
