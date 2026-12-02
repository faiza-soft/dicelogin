import { beforeAll, describe, expect, it } from "vitest";
import { app, as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { nextRunAfter, tickSchedules, zonedToUtc } from "../../src/modules/automation/schedule.service.js";

const PC1 = { deviceId: "pc1-aaaaaaaaaaaa", deviceName: "OFFICE-PC" };
const PC2 = { deviceId: "pc2-bbbbbbbbbbbb", deviceName: "HOME-LAPTOP" };

const FLOW = {
  name: "Check orders",
  steps: [
    { type: "goto", url: "https://shop.example.com/orders" },
    { type: "waitFor", selector: "#orders", timeoutMs: 10000 },
    { type: "ifExists", selector: ".new-order", then: [{ type: "click", selector: ".new-order" }, { type: "screenshot", name: "new order" }], else: [] },
    { type: "type", selector: "input[name=q]", text: "{{profile.name}}" },
    { type: "wait", minMs: 500, maxMs: 1500 },
    { type: "extract", selector: ".total", saveAs: "total" },
  ],
};

describe("schedule times", () => {
  it("local times in the schedule's time zone", () => {
    // 09:00 in Dhaka (UTC+6) is 03:00 UTC
    expect(zonedToUtc("Asia/Dhaka", 2026, 11, 3, 9, 0).toISOString()).toBe("2026-12-03T03:00:00.000Z");
    // New York in summer (UTC-4) and winter (UTC-5)
    expect(zonedToUtc("America/New_York", 2026, 6, 1, 9, 0).toISOString()).toBe("2026-07-01T13:00:00.000Z");
    expect(zonedToUtc("America/New_York", 2026, 11, 1, 9, 0).toISOString()).toBe("2026-12-01T14:00:00.000Z");
  });

  it("next run: later today, tomorrow, the next allowed weekday, or every N hours", () => {
    const s = { mode: "times", times: ["09:00", "18:30"], days: [], everyHours: null, timezone: "Asia/Dhaka" };
    // 2026-12-02 10:00 Dhaka (Wednesday) → 18:30 the same day
    expect(nextRunAfter(s, new Date("2026-12-02T04:00:00Z"))!.toISOString()).toBe("2026-12-02T12:30:00.000Z");
    // after 18:30 → 09:00 tomorrow
    expect(nextRunAfter(s, new Date("2026-12-02T13:00:00Z"))!.toISOString()).toBe("2026-12-03T03:00:00.000Z");
    // weekdays Mon–Fri only: Friday evening → Monday 09:00
    const weekdays = { ...s, times: ["09:00"], days: [1, 2, 3, 4, 5] };
    expect(nextRunAfter(weekdays, new Date("2026-12-04T13:00:00Z"))!.toISOString()).toBe("2026-12-07T03:00:00.000Z");
    expect(nextRunAfter({ mode: "interval", times: [], days: [], everyHours: 6, timezone: "UTC" }, new Date("2026-12-02T00:00:00Z"))!.toISOString()).toBe(
      "2026-12-02T06:00:00.000Z",
    );
  });
});

describe.skipIf(!hasTestDb)("automation workloads (P6)", () => {
  let owner: Session;
  let member: Session;
  let OWNER = "";
  let P1 = "";
  let P2 = "";
  let PHIDDEN = "";
  let flowId = "";

  const desktop = (s: Session, ws?: string) => as(s, ws); // as() already sends the desktop client header
  const web = (s: Session) => ({
    post: (url: string, body?: object) => request(app).post(url).set("Authorization", `Bearer ${s.accessToken}`).send(body ?? {}),
  });

  beforeAll(async () => {
    await resetDb();
    await createUser("owner@test.dev");
    await givePlan("owner@test.dev");
    await createUser("member@test.dev");
    owner = await login("owner@test.dev");
    member = await login("member@test.dev");
    OWNER = (await prisma.user.findUniqueOrThrow({ where: { email: "owner@test.dev" } })).id;
    const G = (await as(owner).post("/api/groups", { name: "Shops" })).body.group.id;
    P1 = (await as(owner).post("/api/profiles", { ...baseProfile, name: "Shop 1", groupId: G })).body.profile.id;
    P2 = (await as(owner).post("/api/profiles", { ...baseProfile, name: "Shop 2", groupId: G })).body.profile.id;
    PHIDDEN = (await as(owner).post("/api/profiles", { ...baseProfile, name: "Private" })).body.profile.id;
    const MID = (await as(owner).post("/api/team/members", { email: "member@test.dev", role: "MEMBER", groupIds: [G] })).body.member.id;
    await as(member).post(`/api/team/invitations/${MID}/accept`);
  });

  it("flows: steps are checked; members can read but not write", async () => {
    const bad = await as(owner).post("/api/flows", { name: "x", steps: [{ type: "solveCaptcha" }] });
    expect(bad.status).toBe(400);
    const badUrl = await as(owner).post("/api/flows", { name: "x", steps: [{ type: "goto", url: "file:///c:/windows" }] });
    expect(badUrl.status).toBe(400);
    const ok = await as(owner).post("/api/flows", FLOW);
    expect(ok.status).toBe(201);
    flowId = ok.body.flow.id;
    expect((await as(member, OWNER).get("/api/flows")).body.flows).toHaveLength(1);
    expect((await as(member, OWNER).post("/api/flows", FLOW)).status).toBe(403);
  });

  it("a run creates one task per profile; a computer claims them with the flow's steps", async () => {
    const res = await as(owner).post("/api/runs", { name: "Morning check", kind: "flow", flowId, profileIds: [P1, P2], params: { closeWhenDone: true } });
    expect(res.status).toBe(201);
    expect(res.body.run._count.tasks).toBe(2);

    expect((await web(owner).post("/api/tasks/claim", { ...PC1, limit: 5 })).status).toBe(403);
    const claimed = (await desktop(owner).post("/api/tasks/claim", { ...PC1, limit: 1 })).body.tasks;
    expect(claimed).toHaveLength(1);
    expect(claimed[0]).toMatchObject({ profileId: P1, profileName: "Shop 1", kind: "flow", flow: { name: "Check orders" } });
    expect(claimed[0].flow.steps).toHaveLength(6);

    // the second computer gets the other one, never the same
    const other = (await desktop(owner).post("/api/tasks/claim", { ...PC2, limit: 5 })).body.tasks;
    expect(other.map((t: { profileId: string }) => t.profileId)).toEqual([P2]);

    // only the computer that took it can report it
    expect((await desktop(owner).post(`/api/tasks/${claimed[0].id}/finish`, { deviceId: PC2.deviceId, status: "done" })).status).toBe(409);
    await desktop(owner).post(`/api/tasks/${claimed[0].id}/finish`, { deviceId: PC1.deviceId, status: "done", result: { total: "42.00" }, log: "ok" });
    await desktop(owner).post(`/api/tasks/${other[0].id}/finish`, { deviceId: PC2.deviceId, status: "failed", error: "Element .total not found" });

    const run = (await as(owner).get(`/api/runs/${res.body.run.id}`)).body.run;
    expect(run.finished).toBe(true);
    expect(run.counts).toMatchObject({ done: 1, failed: 1 });
    expect(run.tasks.find((t: { profileId: string }) => t.profileId === P1).result).toEqual({ total: "42.00" });
  });

  it("a run for one computer isn't taken by another; cancel stops what hasn't started", async () => {
    const res = await as(owner).post("/api/runs", { kind: "open", profileIds: [P1, P2], params: { closeAfterMin: 5 }, ...PC1 });
    expect((await desktop(owner).post("/api/tasks/claim", { ...PC2, limit: 5 })).body.tasks).toHaveLength(0);
    const one = (await desktop(owner).post("/api/tasks/claim", { ...PC1, limit: 1 })).body.tasks[0];
    const c = await as(owner).post(`/api/runs/${res.body.run.id}/cancel`);
    expect(c.body.cancelled).toBe(1);
    expect((await desktop(owner).get(`/api/tasks/${one.id}/cancelled`)).body.cancelled).toBe(true);
    expect((await desktop(owner).post("/api/tasks/claim", { ...PC1, limit: 5 })).body.tasks).toHaveLength(0);
  });

  it("a member's runs and claims only reach profiles of their groups", async () => {
    const res = await as(member, OWNER).post("/api/runs", { kind: "open", profileIds: [P1, PHIDDEN] });
    expect(res.status).toBe(201);
    expect(res.body.run._count.tasks).toBe(1);
    // a task the owner queued for a hidden profile isn't handed to the member's computer
    await as(owner).post("/api/runs", { kind: "open", profileIds: [PHIDDEN] });
    const got = (await desktop(member, OWNER).post("/api/tasks/claim", { ...PC2, limit: 10 })).body.tasks;
    expect(got.map((t: { profileId: string }) => t.profileId)).toEqual([P1]);
  });

  it("scripts must be a .js file name, not a path", async () => {
    expect((await as(owner).post("/api/runs", { kind: "script", scriptName: "..\\..\\evil.js", profileIds: [P1] })).status).toBe(400);
    expect((await as(owner).post("/api/runs", { kind: "script", scriptName: "check-orders.js", profileIds: [P1] })).status).toBe(201);
  });

  it("schedules queue tasks for their computer when due, and mark them missed if nobody runs them", async () => {
    await prisma.task.updateMany({ where: { ownerId: OWNER, status: "queued" }, data: { status: "cancelled" } });
    const res = await as(owner).post("/api/schedules", {
      name: "Daily open",
      profileIds: [P1],
      action: "open",
      params: { closeAfterMin: 20 },
      times: ["09:00"],
      days: [1, 2, 3, 4, 5],
      timezone: "Asia/Dhaka",
      ...PC1,
    });
    expect(res.status).toBe(201);
    const s = res.body.schedule;
    expect(new Date(s.nextRunAt).getUTCHours()).toBe(3);
    expect((await as(member, OWNER).post("/api/schedules", { ...res.body.schedule, id: undefined })).status).toBe(403);

    const due = new Date(s.nextRunAt);
    const tick = await tickSchedules(due);
    expect(tick.queued).toBe(1);
    // a second tick at the same moment doesn't queue again
    expect((await tickSchedules(due)).queued).toBe(0);
    const after = await prisma.schedule.findUniqueOrThrow({ where: { id: s.id } });
    expect(after.nextRunAt!.getTime()).toBeGreaterThan(due.getTime());

    const task = await prisma.task.findFirstOrThrow({ where: { scheduleId: s.id } });
    expect(task).toMatchObject({ deviceId: PC1.deviceId, status: "queued", kind: "open" });
    await tickSchedules(new Date(due.getTime() + 31 * 60_000));
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).status).toBe("missed");

    expect((await as(owner).post("/api/schedules", { name: "bad", profileIds: [P1], action: "open", times: [], ...PC1 })).status).toBe(400);
    expect((await as(owner).post("/api/schedules", { name: "bad", profileIds: [P1], action: "open", times: ["25:00"], ...PC1 })).status).toBe(400);
  });

  it("the cloud API can start runs with the launch permission", async () => {
    const key = (await as(owner).post("/api/api-keys", { name: "runner", scopes: ["launch"] })).body.key;
    const res = await request(app)
      .post("/api/v1/runs")
      .set("Authorization", `Bearer ${key}`)
      .send({ kind: "flow", flowId, profileIds: [P2] });
    expect(res.status).toBe(201);
    expect((await prisma.run.findUniqueOrThrow({ where: { id: res.body.run.id } })).source).toBe("api");
    const readOnly = (await as(owner).post("/api/api-keys", { name: "reader", scopes: ["profiles:read"] })).body.key;
    expect((await request(app).get("/api/v1/runs").set("Authorization", `Bearer ${readOnly}`)).status).toBe(403);
  });
});
