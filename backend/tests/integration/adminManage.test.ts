import { beforeAll, describe, expect, it, vi } from "vitest";
import { app, as, createUser, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";

// Managing accounts from the admin area: lists, one account's details, workspaces, coupons, releases, app errors.

const staffLogin = async (email: string, role: "SUPER_ADMIN" | "ADMIN" | "SUPPORT" | "FINANCE"): Promise<Session> => {
  await createUser(email);
  const secret = generateTotpSecret();
  await prisma.user.update({ where: { email }, data: { role, twoFactorSecret: encryptSecret(secret), twoFactorEnabledAt: new Date() } });
  const first = await request(app).post("/api/auth/login").set("X-DiceLogin-Client", "desktop").send({ email, password: "Passw0rd!" });
  const done = await request(app)
    .post("/api/auth/login/2fa")
    .set("X-DiceLogin-Client", "desktop")
    .send({ ticket: first.body.ticket, code: totpAt(secret, currentStep()) });
  if (done.status !== 200) throw new Error(`staff login failed: ${JSON.stringify(done.body)}`);
  return { accessToken: done.body.accessToken, refreshToken: done.body.refreshToken, email };
};

describe.skipIf(!hasTestDb)("admin area — managing", () => {
  let root: Session;
  let admin: Session;
  let support: Session;
  let finance: Session;
  let ownerId = "";

  beforeAll(async () => {
    await resetDb();
    root = await staffLogin("root@test.dev", "SUPER_ADMIN");
    admin = await staffLogin("admin@test.dev", "ADMIN");
    support = await staffLogin("support@test.dev", "SUPPORT");
    finance = await staffLogin("finance@test.dev", "FINANCE");
    await createUser("owner@test.dev");
    await createUser("mate@test.dev");
    ownerId = (await prisma.user.findUniqueOrThrow({ where: { email: "owner@test.dev" } })).id;
  });

  it("something that isn't there answers 404, not a server error", async () => {
    const r = await as(root).patch("/api/admin/system/announcements/nope", { active: false });
    expect(r.status).toBe(404);
    expect(r.body.error.code).toBe("NOT_FOUND");
    expect((await as(root).delete("/api/admin/system/releases/nope")).status).toBe(404);
    expect((await as(root).patch("/api/admin/billing/coupons/nope", { active: false })).status).toBe(404);
    expect((await as(root).patch("/api/admin/tickets/nope", { status: "closed" })).status).toBe(404);
  });

  it("a change touches only what it sends: turning an announcement off keeps its type and audience", async () => {
    const made = await as(root).post("/api/admin/system/announcements", { title: "Heads up", body: "Short downtime tonight", level: "critical", audience: "desktop" });
    expect(made.status).toBe(201);
    const id = made.body.announcement.id as string;
    expect((await as(root).patch(`/api/admin/system/announcements/${id}`, { active: false })).status).toBe(200);
    const row = await prisma.announcement.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ active: false, level: "critical", audience: "desktop", title: "Heads up" });
  });

  it("a database outage answers 503, not 401 (nobody gets signed out)", async () => {
    const { Prisma } = await import("@prisma/client");
    const spy = vi.spyOn(prisma.user, "findUnique").mockRejectedValueOnce(new Prisma.PrismaClientInitializationError("Can't reach database server", "6.0.0"));
    const r = await as(admin).get("/api/admin/users?limit=1");
    spy.mockRestore();
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe("SERVICE_UNAVAILABLE");
    // and a broken token is still a 401
    expect((await as("not-a-token").get("/api/admin/users?limit=1")).status).toBe(401);
  });

  it("sorts the users list", async () => {
    const emails = async (sort: string) =>
      ((await as(admin).get(`/api/admin/users?sort=${sort}&limit=100`)).body.items as { email: string }[]).map((u) => u.email);
    const az = await emails("email");
    expect(az).toEqual([...az].sort());
    expect(await emails("-email")).toEqual([...az].sort().reverse());
    await prisma.profile.create({ data: { userId: ownerId, name: "P1" } });
    expect((await emails("-profiles"))[0]).toBe("owner@test.dev");
  });

  it("finance doesn't see where a customer signs in; each role sees its part of the account", async () => {
    await login("owner@test.dev");
    const full = await as(support).get(`/api/admin/users/${ownerId}`);
    expect(full.body.user.devices.length).toBeGreaterThan(0);
    expect(full.body.user.loginEvents.length).toBeGreaterThan(0);
    const fin = await as(finance).get(`/api/admin/users/${ownerId}`);
    expect(fin.status).toBe(200);
    expect(fin.body.user.devices).toBeUndefined();
    expect(fin.body.user.loginEvents).toBeUndefined();

    const finRel = (await as(finance).get(`/api/admin/users/${ownerId}/related`)).body;
    expect(finRel.profiles).toHaveLength(1);
    expect(finRel.invoices).toEqual([]);
    expect(finRel.tickets).toBeNull();
    expect(finRel.log).toBeNull();
    const supRel = (await as(support).get(`/api/admin/users/${ownerId}/related`)).body;
    expect(supRel.tickets).toEqual([]);
    expect(supRel.invoices).toBeNull();
    expect((await as(admin).get("/api/admin/users/nope/related")).status).toBe(404);
  });

  it("signs out one device, and sends a password reset code", async () => {
    const s = await login("owner@test.dev", "Passw0rd!", "OTHER-PC");
    const device = await prisma.device.findFirstOrThrow({ where: { userId: ownerId, name: "OTHER-PC", revokedAt: null } });
    expect((await as(finance).post(`/api/admin/users/${ownerId}/devices/${device.id}/sign-out`)).status).toBe(403);
    expect((await as(support).post(`/api/admin/users/${ownerId}/devices/${device.id}/sign-out`)).status).toBe(200);
    expect((await as(s).get("/api/auth/me")).status).toBe(401);
    // the other device stays signed in
    expect(await prisma.device.count({ where: { userId: ownerId, revokedAt: null } })).toBeGreaterThan(0);
    expect((await as(support).post(`/api/admin/users/${ownerId}/devices/${device.id}/sign-out`)).status).toBe(404);

    // tests send no email: the code is saved, and the staff member is told the email didn't go
    const reset = await as(support).post(`/api/admin/users/${ownerId}/password-reset`);
    expect(reset.status).toBe(502);
    expect(reset.body.error.code).toBe("EMAIL_FAILED");
    const u = await prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
    expect(u.otpPurpose).toBe("reset");
    const log = (await as(root).get(`/api/admin/log?target=${ownerId}`)).body.items.map((i: { action: string }) => i.action);
    expect(log).toContain("user.sign-out-device");
  });

  it("blocks for good or until a set time; a timed block ends by itself", async () => {
    await createUser("blocked@test.dev");
    const id = (await prisma.user.findUniqueOrThrow({ where: { email: "blocked@test.dev" } })).id;
    const past = new Date(Date.now() - 1000).toISOString();
    expect((await as(admin).post(`/api/admin/users/${id}/block`, { reason: "Spam", until: past })).status).toBe(400);

    const until = new Date(Date.now() + 7 * 86400_000).toISOString();
    expect((await as(admin).post(`/api/admin/users/${id}/suspend`, { reason: "Spam", until })).status).toBe(200);
    expect((await request(app).post("/api/auth/login").send({ email: "blocked@test.dev", password: "Passw0rd!" })).body.error.code).toBe("ACCOUNT_SUSPENDED");
    const shown = (await as(admin).get(`/api/admin/users/${id}`)).body.user;
    expect(shown.suspendedUntil).toBe(until);
    expect((await as(admin).get("/api/admin/users?status=blocked")).body.items.map((u: { email: string }) => u.email)).toContain("blocked@test.dev");

    // the time runs out: the account can sign in again and isn't listed as blocked
    await prisma.user.update({ where: { id }, data: { suspendedUntil: new Date(Date.now() - 1000) } });
    expect((await as(admin).get("/api/admin/users?status=suspended")).body.items.map((u: { email: string }) => u.email)).not.toContain("blocked@test.dev");
    expect((await request(app).post("/api/auth/login").send({ email: "blocked@test.dev", password: "Passw0rd!" })).status).toBe(200);
    expect(await prisma.user.findUniqueOrThrow({ where: { id } })).toMatchObject({ suspendedAt: null, suspendReason: null, suspendedUntil: null });

    // signed in, then the timed block ends while the session is open: the next request works
    const s = await login("blocked@test.dev");
    await as(admin).post(`/api/admin/users/${id}/suspend`, { reason: "Again", until });
    expect((await as(s).get("/api/auth/me")).status).not.toBe(200);
    await prisma.user.update({ where: { id }, data: { suspendedUntil: new Date(Date.now() - 1000) } });
    const again = await login("blocked@test.dev");
    expect((await as(again).get("/api/profiles")).status).toBe(200);

    // without a time: blocked until unblocked
    expect((await as(admin).post(`/api/admin/users/${id}/suspend`, { reason: "For good" })).status).toBe(200);
    expect((await as(admin).get(`/api/admin/users/${id}`)).body.user.suspendedUntil).toBeNull();
    expect((await as(admin).post(`/api/admin/users/${id}/unblock`)).status).toBe(200);
  });

  it("opens a workspace and removes a member or an invite", async () => {
    const mateId = (await prisma.user.findUniqueOrThrow({ where: { email: "mate@test.dev" } })).id;
    const member = await prisma.teamMember.create({
      data: { ownerId, userId: mateId, email: "mate@test.dev", role: "MEMBER", status: "active", joinedAt: new Date() },
    });
    const invite = await prisma.teamMember.create({ data: { ownerId, email: "later@test.dev", role: "MANAGER" } });
    await prisma.profileGroup.create({ data: { userId: ownerId, name: "Shops" } });

    const ws = await as(support).get(`/api/admin/workspaces/${ownerId}`);
    expect(ws.status).toBe(200);
    expect(ws.body.owner.email).toBe("owner@test.dev");
    expect(ws.body.members.map((m: { email: string }) => m.email).sort()).toEqual(["later@test.dev", "mate@test.dev"]);
    expect(ws.body.groups[0].name).toBe("Shops");
    expect(ws.body.profiles[0].name).toBe("P1");
    expect(JSON.stringify(ws.body)).not.toMatch(/cookie|password|pinHash/i);

    expect((await as(support).delete(`/api/admin/workspaces/${ownerId}/members/${member.id}`)).status).toBe(403);
    expect((await as(admin).delete(`/api/admin/workspaces/${ownerId}/members/${member.id}`)).status).toBe(200);
    expect((await as(admin).delete(`/api/admin/workspaces/${ownerId}/members/${invite.id}`)).status).toBe(200);
    expect((await as(admin).delete(`/api/admin/workspaces/${ownerId}/members/${invite.id}`)).status).toBe(404);
    expect(await prisma.teamMember.count({ where: { ownerId } })).toBe(0);
    expect((await as(admin).get("/api/admin/workspaces/nope")).status).toBe(404);
  });

  it("edits and deletes coupons (a used one can only be turned off)", async () => {
    const made = await as(finance).post("/api/admin/billing/coupons", { code: "SAVE10", percentOff: 10 });
    expect(made.status).toBe(201);
    const id = made.body.coupon.id;
    expect((await as(admin).put(`/api/admin/billing/coupons/${id}`, { description: "x", percentOff: 20 })).status).toBe(403);
    const edited = await as(finance).put(`/api/admin/billing/coupons/${id}`, { description: "Spring", amountOff: 500, maxRedemptions: 5 });
    expect(edited.status).toBe(200);
    expect(edited.body.coupon).toMatchObject({ code: "SAVE10", description: "Spring", percentOff: null, amountOff: 500, maxRedemptions: 5 });
    expect((await as(finance).put(`/api/admin/billing/coupons/${id}`, { percentOff: 10, amountOff: 100 })).status).toBe(400);

    await prisma.coupon.update({ where: { id }, data: { redemptions: 3 } });
    expect((await as(finance).put(`/api/admin/billing/coupons/${id}`, { amountOff: 500, maxRedemptions: 2 })).status).toBe(400);
    expect((await as(finance).delete(`/api/admin/billing/coupons/${id}`)).status).toBe(400);
    await prisma.coupon.update({ where: { id }, data: { redemptions: 0 } });
    expect((await as(finance).delete(`/api/admin/billing/coupons/${id}`)).status).toBe(200);
    expect(await prisma.coupon.count({ where: { id } })).toBe(0);
  });

  it("edits a release's notes and links (not its version)", async () => {
    const version = "9.1.0";
    const made = await as(admin).post("/api/admin/system/releases", { version, notes: "First", downloadUrl: "https://example.com/a.exe" });
    expect(made.status).toBe(201);
    const id = made.body.release.id;
    const edited = await as(admin).put(`/api/admin/system/releases/${id}`, {
      notes: "Fixed notes",
      downloads: { windows: "https://example.com/b.exe", macArm64: "https://example.com/b.dmg" },
    });
    expect(edited.status).toBe(200);
    expect(edited.body.release).toMatchObject({ version, notes: "Fixed notes", downloadUrl: "https://example.com/b.exe" });
    expect(edited.body.release.downloads.macArm64).toBe("https://example.com/b.dmg");
    expect((await as(admin).put(`/api/admin/system/releases/${id}`, { notes: "x", downloadUrl: "javascript:alert(1)" })).status).toBe(400);
    expect((await as(admin).put(`/api/admin/system/releases/${id}`, { notes: "x", downloads: { linuxDeb: "http://example.com/a.deb" } })).status).toBe(400);
    expect((await as(admin).post("/api/admin/system/releases", { version: "9.2.0", downloadUrl: "javascript:alert(1)" })).status).toBe(400);
    expect((await as(support).put(`/api/admin/system/releases/${id}`, { notes: "x" })).status).toBe(403);
  });

  it("deletes one app error, or every one the list shows", async () => {
    await prisma.clientError.createMany({
      data: [
        { kind: "launch", message: "proxy refused" },
        { kind: "launch", message: "proxy timed out" },
        { kind: "crash", message: "renderer gone" },
      ],
    });
    const one = await prisma.clientError.findFirstOrThrow({ where: { message: "renderer gone" } });
    expect((await as(support).delete(`/api/admin/errors/${one.id}`)).status).toBe(403);
    expect((await as(admin).delete(`/api/admin/errors/${one.id}`)).status).toBe(200);
    expect((await as(admin).delete(`/api/admin/errors/${one.id}`)).status).toBe(404);

    await prisma.clientError.create({ data: { kind: "crash", message: "proxy in a crash" } });
    const cleared = await as(admin).delete("/api/admin/errors?kind=launch&q=proxy");
    expect(cleared.body.deleted).toBe(2);
    expect((await prisma.clientError.findMany()).map((e) => e.message)).toEqual(["proxy in a crash"]);
  });
});
