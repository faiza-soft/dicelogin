import { beforeAll, describe, expect, it } from "vitest";
import { app, as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";

const pc = { deviceId: "pc1-aaaaaaaaaaaa", deviceName: "OFFICE-PC" };

describe.skipIf(!hasTestDb)("security and monitoring (P7)", () => {
  let owner: Session;
  let member: Session;
  let OWNER = "";
  let P = "";

  beforeAll(async () => {
    await resetDb();
    await createUser("owner@test.dev");
    await givePlan("owner@test.dev");
    await createUser("member@test.dev");
    owner = await login("owner@test.dev");
    member = await login("member@test.dev");
    OWNER = (await prisma.user.findUniqueOrThrow({ where: { email: "owner@test.dev" } })).id;
    const G = (await as(owner).post("/api/groups", { name: "Shop" })).body.group.id;
    P = (await as(owner).post("/api/profiles", { ...baseProfile, name: "Shop 1", groupId: G })).body.profile.id;
    const MID = (await as(owner).post("/api/team/members", { email: "member@test.dev", role: "MANAGER", groupIds: [G] })).body.member.id;
    await as(member).post(`/api/team/invitations/${MID}/accept`);
  });

  // ─── 7.2 login history ───
  it("records sign-ins, wrong passwords and unknown emails", async () => {
    await request(app).post("/api/auth/login").set("X-DiceLogin-Client", "desktop").send({ email: "owner@test.dev", password: "nope", deviceName: "TEST-PC" });
    await request(app).post("/api/auth/login").set("X-DiceLogin-Client", "desktop").send({ email: "ghost@test.dev", password: "x" });
    const res = await as(owner).get("/api/account/login-history");
    expect(res.status).toBe(200);
    const results = res.body.items.map((i: { result: string }) => i.result);
    expect(results).toEqual(["wrong_password", "ok"]);
    expect(res.body.items[1]).toMatchObject({ device: "TEST-PC", client: "desktop" });
    // the unknown email is kept for staff, with no account attached
    expect(await prisma.loginEvent.count({ where: { email: "ghost@test.dev", userId: null } })).toBe(1);
    // nobody else's history
    expect((await as(member).get("/api/account/login-history")).body.items.every((i: { result: string }) => i.result === "ok")).toBe(true);
  });

  it("records failed and successful two-step codes", async () => {
    await createUser("tfa@test.dev");
    const secret = generateTotpSecret();
    await prisma.user.update({ where: { email: "tfa@test.dev" }, data: { twoFactorSecret: encryptSecret(secret), twoFactorEnabledAt: new Date() } });
    const step1 = await request(app).post("/api/auth/login").set("X-DiceLogin-Client", "desktop").send({ email: "tfa@test.dev", password: "Passw0rd!" });
    await request(app).post("/api/auth/login/2fa").set("X-DiceLogin-Client", "desktop").send({ ticket: step1.body.ticket, code: "000000" });
    const ok = await request(app)
      .post("/api/auth/login/2fa")
      .set("X-DiceLogin-Client", "desktop")
      .send({ ticket: step1.body.ticket, code: totpAt(secret, currentStep()) });
    expect(ok.status).toBe(200);
    const items = (await as(ok.body.accessToken).get("/api/account/login-history")).body.items;
    expect(items.map((i: { result: string; twoFactor: boolean }) => [i.result, i.twoFactor])).toEqual([
      ["ok", true],
      ["2fa_failed", true],
    ]);
  });

  it("security emails can be turned off and on", async () => {
    expect((await as(owner).get("/api/account/security-alerts")).body.enabled).toBe(true);
    expect((await as(owner).put("/api/account/security-alerts", { enabled: false })).body.enabled).toBe(false);
    expect((await as(owner).get("/api/account/security-alerts")).body.enabled).toBe(false);
    await as(owner).put("/api/account/security-alerts", { enabled: true });
  });

  // ─── 7.1 profile PIN ───
  it("a PIN hides the profile's secrets until it is entered, and the hash never leaves the server", async () => {
    expect((await as(owner).put(`/api/profiles/${P}/pin`, { pin: "12" })).body.error.code).toBe("INVALID_PIN");
    expect((await as(owner).put(`/api/profiles/${P}/pin`, { pin: "4821" })).body.hasPin).toBe(true);

    const list = await as(owner).get("/api/profiles");
    expect(list.body.profiles.find((p: { id: string }) => p.id === P).hasPin).toBe(true);
    expect(JSON.stringify(list.body)).not.toContain("pinHash");

    const blocked = await as(owner).get(`/api/profiles/${P}`);
    expect(blocked.status).toBe(423);
    expect(blocked.body.error.code).toBe("PIN_REQUIRED");
    expect((await as(owner).post("/api/profiles/export", { ids: [P] })).status).toBe(423);
    expect((await as(owner).post(`/api/profiles/${P}/clone`, {})).status).toBe(423);

    expect((await as(owner).post(`/api/profiles/${P}/pin/verify`, { pin: "0000" })).status).toBe(403);
    const { token } = (await as(owner).post(`/api/profiles/${P}/pin/verify`, { pin: "4821" })).body;
    expect(token).toBeTruthy();
    const open = await as(owner).get(`/api/profiles/${P}`).set("X-Profile-Unlock", token);
    expect(open.status).toBe(200);
    expect(open.body.profile.hasPin).toBe(true);
    expect(JSON.stringify(open.body)).not.toContain("pinHash");

    // someone else's unlock token doesn't count
    expect((await as(member, OWNER).get(`/api/profiles/${P}`).set("X-Profile-Unlock", token)).status).toBe(423);
  });

  it("a manager needs the current PIN to change it; the owner can reset it", async () => {
    const m = as(member, OWNER);
    expect((await m.put(`/api/profiles/${P}/pin`, { pin: null })).body.error.code).toBe("WRONG_PIN");
    expect((await m.put(`/api/profiles/${P}/pin`, { pin: "5555", currentPin: "4821" })).body.hasPin).toBe(true);
    expect((await as(owner).put(`/api/profiles/${P}/pin`, { pin: null })).body.hasPin).toBe(false);
    expect((await as(owner).get(`/api/profiles/${P}`)).status).toBe(200);
  });

  it("locks out after 5 wrong PINs", async () => {
    await as(owner).put(`/api/profiles/${P}/pin`, { pin: "2468" });
    for (let i = 0; i < 5; i++) await as(member, OWNER).post(`/api/profiles/${P}/pin/verify`, { pin: "1111" });
    const locked = await as(member, OWNER).post(`/api/profiles/${P}/pin/verify`, { pin: "2468" });
    expect(locked.status).toBe(429);
    // only for that person
    expect((await as(owner).post(`/api/profiles/${P}/pin/verify`, { pin: "2468" })).status).toBe(200);
    await as(owner).put(`/api/profiles/${P}/pin`, { pin: null });
  });

  // ─── 7.5 usage statistics ───
  it("counts how long profiles were open, per profile and per person", async () => {
    await as(owner).post(`/api/profiles/${P}/lock`, pc);
    // pretend it opened 30 minutes ago
    await prisma.profileSession.updateMany({ where: { profileId: P }, data: { startedAt: new Date(Date.now() - 30 * 60_000) } });
    await as(owner).post("/api/profiles/locks/heartbeat", { ...pc, profileIds: [P] });
    await as(owner).post(`/api/profiles/${P}/unlock`, pc);

    const res = await as(owner).get("/api/usage?days=7");
    expect(res.status).toBe(200);
    expect(res.body.totals.opens).toBe(1);
    expect(res.body.totals.hours).toBeGreaterThan(0.45);
    expect(res.body.byDay).toHaveLength(7);
    expect(res.body.topProfiles[0]).toMatchObject({ profileId: P, name: "Shop 1", opens: 1 });
    expect(res.body.byMember[0].email).toBe("owner@test.dev");

    const csv = await as(owner).get("/api/usage/sessions.csv?days=7");
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.text).toContain("Shop 1");
    expect(csv.text).toContain("OFFICE-PC");

    // a manager isn't an admin
    expect((await as(member, OWNER).get("/api/usage")).status).toBe(403);
  });

  it("opening again on the same computer doesn't start a new session", async () => {
    await as(owner).post(`/api/profiles/${P}/lock`, pc);
    await as(owner).post(`/api/profiles/${P}/lock`, pc);
    expect(await prisma.profileSession.count({ where: { profileId: P, endedAt: null } })).toBe(1);
    await as(owner).post(`/api/profiles/${P}/unlock`, pc);
  });

  // ─── 7.6 error reports ───
  it("stores error reports from the app and only staff can read them", async () => {
    const bad = await as(owner).post("/api/client-errors", { reports: [{ kind: "other", message: "x" }] });
    expect(bad.status).toBe(400);
    const res = await as(owner).post("/api/client-errors", {
      reports: [{ kind: "launch", message: "Chrome did not start", details: { engine: "chromium" }, appVersion: "0.1.0", os: "Windows 11" }],
    });
    expect(res.status).toBe(201);
    expect(await prisma.clientError.count({ where: { userId: OWNER, kind: "launch" } })).toBe(1);
    expect((await as(owner).get("/api/admin/errors")).status).toBe(404);
  });
});
