import { beforeAll, describe, expect, it } from "vitest";
import { app, as, baseProfile, createUser, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";
import { clearSettingsCache, compareVersions } from "../../src/modules/system/settings.js";

const staff = async (email: string, role: "SUPPORT" | "ADMIN" | "SUPER_ADMIN" | "FINANCE"): Promise<Session> => {
  await createUser(email);
  const secret = generateTotpSecret();
  await prisma.user.update({ where: { email }, data: { role, twoFactorSecret: encryptSecret(secret), twoFactorEnabledAt: new Date() } });
  const first = await request(app).post("/api/auth/login").set("X-DiceLogin-Client", "desktop").send({ email, password: "Passw0rd!" });
  const done = await request(app)
    .post("/api/auth/login/2fa")
    .set("X-DiceLogin-Client", "desktop")
    .send({ ticket: first.body.ticket, code: totpAt(secret, currentStep()) });
  return { accessToken: done.body.accessToken, refreshToken: done.body.refreshToken, email };
};

describe("version compare", () => {
  it("orders versions numerically", () => {
    expect(compareVersions("0.10.0", "0.9.9")).toBe(1);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
    expect(compareVersions("0.1.0", "0.2.0")).toBe(-1);
  });
});

describe.skipIf(!hasTestDb)("support, announcements, releases, abuse and maintenance", () => {
  let customer: Session;
  let other: Session;
  let support: Session;
  let admin: Session;
  let root: Session;
  let ticketId = "";

  beforeAll(async () => {
    await resetDb();
    await prisma.systemSetting.deleteMany({ where: { key: { not: "launchPromo" } } });
    await prisma.announcement.deleteMany();
    await prisma.appRelease.deleteMany();
    await prisma.abuseReport.deleteMany();
    clearSettingsCache();
    await createUser("cust@test.dev");
    await createUser("other@test.dev");
    customer = await login("cust@test.dev");
    other = await login("other@test.dev");
    support = await staff("help@test.dev", "SUPPORT");
    admin = await staff("ops@test.dev", "ADMIN");
    root = await staff("root@test.dev", "SUPER_ADMIN");
  });

  it("customer opens a ticket; nobody else can see it", async () => {
    const res = await as(customer).post("/api/support/tickets", { subject: "Proxy won't connect", category: "technical", body: "It says timeout." });
    expect(res.status).toBe(201);
    ticketId = res.body.ticket.id;
    expect(res.body.ticket.status).toBe("open");
    expect((await as(other).get(`/api/support/tickets/${ticketId}`)).status).toBe(404);
    expect((await as(customer).get("/api/admin/tickets")).status).toBe(404);
  });

  it("staff reply; internal notes and staff emails stay hidden from the customer", async () => {
    expect((await as(admin).post(`/api/admin/tickets/${ticketId}/reply`, { body: "Checking the logs", internal: true })).status).toBe(200);
    expect((await as(support).post(`/api/admin/tickets/${ticketId}/reply`, { body: "Please try SOCKS5." })).status).toBe(200);

    const mine = await as(customer).get(`/api/support/tickets/${ticketId}`);
    expect(mine.body.ticket.status).toBe("pending");
    const bodies = mine.body.ticket.messages.map((m: { body: string }) => m.body);
    expect(bodies).toEqual(["It says timeout.", "Please try SOCKS5."]);
    expect(JSON.stringify(mine.body)).not.toContain("help@test.dev");

    const staffView = await as(support).get(`/api/admin/tickets/${ticketId}`);
    expect(staffView.body.ticket.messages).toHaveLength(3);
    expect(staffView.body.ticket.assignedTo.email).toBe("ops@test.dev");
  });

  it("a customer reply re-opens; staff can close and re-assign", async () => {
    await as(customer).post(`/api/support/tickets/${ticketId}/reply`, { body: "Works now, thanks" });
    expect((await as(customer).get(`/api/support/tickets/${ticketId}`)).body.ticket.status).toBe("open");
    const supportId = (await prisma.user.findUniqueOrThrow({ where: { email: "help@test.dev" } })).id;
    const upd = await as(support).patch(`/api/admin/tickets/${ticketId}`, { status: "closed", assignedToId: supportId });
    expect(upd.status).toBe(200);
    const customerId = (await prisma.user.findUniqueOrThrow({ where: { email: "cust@test.dev" } })).id;
    expect((await as(support).patch(`/api/admin/tickets/${ticketId}`, { assignedToId: customerId })).status).toBe(400);
  });

  it("tickets go to anyone on the support team; lists filter by unassigned", async () => {
    const staffList = await as(support).get("/api/admin/tickets/staff");
    expect(staffList.body.staff.map((s: { email: string }) => s.email).sort()).toEqual(["help@test.dev", "ops@test.dev", "root@test.dev"]);
    const finance = await staff("money@test.dev", "FINANCE");
    const financeId = (await prisma.user.findUniqueOrThrow({ where: { email: "money@test.dev" } })).id;
    expect((await as(support).patch(`/api/admin/tickets/${ticketId}`, { assignedToId: financeId })).status).toBe(400);
    expect((await as(finance).get("/api/admin/tickets/staff")).status).toBe(403);
    const adminId = (await prisma.user.findUniqueOrThrow({ where: { email: "ops@test.dev" } })).id;
    expect((await as(support).patch(`/api/admin/tickets/${ticketId}`, { assignedToId: adminId })).status).toBe(200);
    expect((await as(admin).get("/api/admin/tickets?mine=1")).body.items.map((t: { id: string }) => t.id)).toContain(ticketId);
    expect((await as(admin).get("/api/admin/tickets?assigned=none")).body.items.map((t: { id: string }) => t.id)).not.toContain(ticketId);
    await as(support).patch(`/api/admin/tickets/${ticketId}`, { assignedToId: null });
    expect((await as(admin).get("/api/admin/tickets?assigned=none")).body.items.map((t: { id: string }) => t.id)).toContain(ticketId);
  });

  it("saved replies: shared ones for everyone, private ones for the writer", async () => {
    const shared = await as(support).post("/api/admin/tickets/saved-replies", { title: "Reset link", body: "Hi {{name}}, use the reset link." });
    expect(shared.status).toBe(201);
    const mine = await as(support).post("/api/admin/tickets/saved-replies", { title: "My draft", body: "Just mine", shared: false });
    expect((await as(support).get("/api/admin/tickets/saved-replies")).body.replies).toHaveLength(2);
    expect((await as(admin).get("/api/admin/tickets/saved-replies")).body.replies.map((r: { title: string }) => r.title)).toEqual(["Reset link"]);
    // an admin may edit a shared one; nobody else sees a private one
    expect((await as(admin).patch(`/api/admin/tickets/saved-replies/${shared.body.reply.id}`, { title: "Password reset" })).status).toBe(200);
    expect((await as(admin).delete(`/api/admin/tickets/saved-replies/${mine.body.reply.id}`)).status).toBe(404);
    const helper = await staff("help2@test.dev", "SUPPORT");
    expect((await as(helper).patch(`/api/admin/tickets/saved-replies/${shared.body.reply.id}`, { body: "changed" })).status).toBe(403);
    expect((await as(support).delete(`/api/admin/tickets/saved-replies/${mine.body.reply.id}`)).status).toBe(200);
    expect(await prisma.adminAuditLog.count({ where: { action: { startsWith: "saved-reply." } } })).toBe(4);
  });

  it("announcements show for their audience and time", async () => {
    expect((await as(support).post("/api/admin/system/announcements", { title: "Hello", body: "Text" })).status).toBe(403);
    await as(admin).post("/api/admin/system/announcements", { title: "New version", body: "0.2 is out", audience: "desktop" });
    await as(admin).post("/api/admin/system/announcements", { title: "Old", body: "Gone", endsAt: new Date(Date.now() - 1000).toISOString() });
    const desk = await request(app).get("/api/public/status?audience=desktop");
    expect(desk.body.announcements.map((a: { title: string }) => a.title)).toEqual(["New version"]);
    const web = await request(app).get("/api/public/status?audience=web");
    expect(web.body.announcements).toHaveLength(0);
  });

  it("releases and the minimum desktop version", async () => {
    expect((await as(admin).post("/api/admin/system/releases", { version: "0.2.0", downloadUrl: "https://dl.example.com/DiceLogin-Setup-0.2.0.exe" })).status).toBe(201);
    expect((await as(admin).post("/api/admin/system/releases", { version: "0.2.0" })).status).toBe(409);
    expect((await as(admin).put("/api/admin/system/minimum-version", { version: "0.3.0" })).status).toBe(400);
    expect((await as(admin).put("/api/admin/system/minimum-version", { version: "0.2.0" })).status).toBe(200);

    const old = await request(app).get("/api/public/status?audience=desktop&version=0.1.0");
    expect(old.body).toMatchObject({ updateRequired: true, minimumDesktopVersion: "0.2.0", latest: { version: "0.2.0" } });
    expect((await request(app).get("/api/public/status?version=0.2.0")).body.updateRequired).toBe(false);
  });

  it("anyone can report abuse; staff handle it", async () => {
    const bad = await request(app).post("/api/public/abuse", { reporterEmail: "x@y.com", details: "short" });
    expect(bad.status).toBe(400);
    const ok = await request(app)
      .post("/api/public/abuse")
      .send({ reporterEmail: "victim@example.com", targetEmail: "other@test.dev", category: "spam", details: "This account sends spam from many profiles every day." });
    expect(ok.status).toBe(201);
    const list = await as(support).get("/api/admin/system/abuse?status=new");
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].targetUserId).toBeTruthy();
    const upd = await as(support).patch(`/api/admin/system/abuse/${list.body.items[0].id}`, { status: "resolved", resolution: "Warned the user" });
    expect(upd.body.report.handledBy).toBe("help@test.dev");
    // blocking from a report resolves it and the log links them
    const second = await request(app)
      .post("/api/public/abuse")
      .send({ reporterEmail: "victim@example.com", targetEmail: "other@test.dev", category: "spam", details: "Still sending spam from many profiles every day." });
    const reportId = (await as(support).get("/api/admin/system/abuse?status=new")).body.items[0].id;
    expect(second.status).toBe(201);
    const otherId = (await prisma.user.findUniqueOrThrow({ where: { email: "other@test.dev" } })).id;
    const custId = (await prisma.user.findUniqueOrThrow({ where: { email: "cust@test.dev" } })).id;
    expect((await as(admin).post(`/api/admin/users/${custId}/block`, { reason: "Abuse report", abuseReportId: reportId })).status).toBe(400);
    const blocked = await as(admin).post(`/api/admin/users/${otherId}/block`, { reason: `Abuse report #${reportId.slice(-6)}`, abuseReportId: reportId });
    expect(blocked.status).toBe(200);
    expect((await prisma.abuseReport.findUniqueOrThrow({ where: { id: reportId } })).status).toBe("resolved");
    const log = await prisma.adminAuditLog.findFirstOrThrow({ where: { action: "user.block" }, orderBy: { createdAt: "desc" } });
    expect(JSON.stringify(log.details)).toContain(reportId);
    await as(admin).post(`/api/admin/users/${otherId}/unblock`);
  });

  it("maintenance mode stops customer features but not sign-in, support or admin", async () => {
    expect((await as(admin).put("/api/admin/system/maintenance", { enabled: true, message: "Back at 10:00" })).status).toBe(403);
    expect((await as(root).put("/api/admin/system/maintenance", { enabled: true, message: "Back at 10:00" })).status).toBe(200);

    const blocked = await as(customer).post("/api/profiles", { ...baseProfile, name: "X" });
    expect(blocked.status).toBe(503);
    expect(blocked.body.message).toBe("Back at 10:00");
    const mine = await as(customer).get("/api/support/tickets?perPage=10");
    expect(mine.status).toBe(200);
    expect(mine.body).toMatchObject({ page: 1, perPage: 10 });
    expect(mine.body.items).toHaveLength(Math.min(10, mine.body.total));
    const history = await as(customer).get("/api/account/login-history?perPage=10");
    expect(history.body.total).toBeGreaterThanOrEqual(1);
    expect(history.body.items.length).toBeLessThanOrEqual(10);
    const invoices = await as(customer).get("/api/billing/invoices");
    expect(invoices.status).toBe(200);
    expect(invoices.body).toMatchObject({ page: 1, perPage: 20 });
    expect((await as(customer).get("/api/auth/me")).status).toBe(200);
    expect((await request(app).get("/api/public/status")).body.maintenance.enabled).toBe(true);

    const health = await as(admin).get("/api/admin/system/health");
    expect(health.body.database.ok).toBe(true);
    expect(health.body.maintenance.enabled).toBe(true);

    await as(root).put("/api/admin/system/maintenance", { enabled: false });
    expect((await as(customer).post("/api/profiles", { ...baseProfile, name: "X" })).status).toBe(201);
  });
});
