import { beforeAll, describe, expect, it } from "vitest";
import { app, as, createUser, givePlan, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";
import { testOutbox } from "../../src/shared/utils/sendEmail.js";
import { resumeCampaigns, runCampaign, unsubscribeToken } from "../../src/modules/admin/emails.service.js";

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

const idOf = async (email: string) => (await prisma.user.findUniqueOrThrow({ where: { email } })).id;

describe.skipIf(!hasTestDb)("customer emails, unsubscribe and the email log", () => {
  let admin: Session;
  let support: Session;
  let customer: Session;

  beforeAll(async () => {
    await resetDb();
    testOutbox.length = 0;
    for (const e of ["ann@test.dev", "bob@test.dev", "cat@test.dev", "bounce@test.dev", "blocked@test.dev"]) await createUser(e);
    await givePlan("bob@test.dev", "business");
    await prisma.user.update({ where: { email: "blocked@test.dev" }, data: { suspendedAt: new Date() } });
    customer = await login("ann@test.dev");
    admin = await staff("ops@test.dev", "ADMIN");
    support = await staff("help@test.dev", "SUPPORT");
  });

  it("counts who would get it: customers only, never blocked, plans and unsubscribes respected", async () => {
    const count = async (audience: object, kind = "news") => (await as(admin).post("/api/admin/emails/audience-count", { audience, kind })).body.count;
    expect(await count({})).toBe(4); // ann, bob, cat, bounce — not staff, not blocked
    expect(await count({ plans: ["business"] })).toBe(1);
    expect(await count({ plans: ["free"] })).toBe(3);
    await prisma.user.update({ where: { email: "cat@test.dev" }, data: { marketingOptOut: true } });
    expect(await count({})).toBe(3);
    expect(await count({}, "service")).toBe(4); // service emails still go
    expect((await as(support).post("/api/admin/emails/audience-count", { audience: {}, kind: "news" })).status).toBe(403);
  });

  it("a campaign: draft, test to yourself, send once, can't change after", async () => {
    const created = await as(admin).post("/api/admin/emails", { subject: "Hello {{name}}", body: "New in DiceLogin this month.\n\nSee https://dicelogin.com/news" });
    expect(created.status).toBe(201);
    const id = created.body.campaign.id;
    expect((await as(admin).patch(`/api/admin/emails/${id}`, { audience: { plans: ["free"] } })).status).toBe(200);

    const test = await as(admin).post(`/api/admin/emails/${id}/test`);
    expect(test.body.to).toBe("ops@test.dev");
    expect(testOutbox.at(-1)!.subject).toBe("[Test] Hello Ops");
    testOutbox.length = 0;

    const sent = await as(admin).post(`/api/admin/emails/${id}/send`);
    expect(sent.status).toBe(200);
    expect(sent.body.campaign.total).toBe(2); // ann and bounce (cat opted out, bob is on Business)
    expect((await as(admin).post(`/api/admin/emails/${id}/send`)).status).toBe(400);
    await runCampaign(id);

    const after = (await as(admin).get(`/api/admin/emails/${id}`)).body.campaign;
    expect(after).toMatchObject({ status: "sent", sentCount: 1, failedCount: 1 });
    expect(testOutbox.map((m) => m.to)).toEqual(["ann@test.dev"]);
    expect(testOutbox[0].subject).toBe("Hello Ann");
    expect(testOutbox[0].text).toContain("/unsubscribe?u=");
    expect((await as(admin).patch(`/api/admin/emails/${id}`, { subject: "Changed" })).status).toBe(400);
    expect((await as(admin).delete(`/api/admin/emails/${id}`)).status).toBe(400);

    const log = await as(support).get(`/api/admin/email-log?campaign=${id}`);
    expect(log.body.items.map((l: { status: string }) => l.status).sort()).toEqual(["failed", "sent"]);
    expect(log.body.items.find((l: { status: string }) => l.status === "failed").error).toContain("Mailbox");
  });

  it("a restart carries on without sending anyone twice", async () => {
    const c = await prisma.emailCampaign.create({
      data: { subject: "Terms", body: "Our terms change next month.", kind: "service", audience: {}, status: "sending", total: 4, createdById: "x", createdByEmail: "ops@test.dev" },
    });
    // ann got it before the restart; bob's letter was half-way out
    await prisma.emailLog.create({ data: { to: "ann@test.dev", userId: await idOf("ann@test.dev"), subject: "Terms", type: "campaign", campaignId: c.id, status: "sent" } });
    await prisma.emailLog.create({ data: { to: "bob@test.dev", userId: await idOf("bob@test.dev"), subject: "Terms", type: "campaign", campaignId: c.id, status: "pending" } });
    await prisma.emailCampaign.update({ where: { id: c.id }, data: { sentCount: 1 } });
    testOutbox.length = 0;
    expect(await resumeCampaigns()).toBe(1);
    await runCampaign(c.id);
    expect(testOutbox.map((m) => m.to).sort()).toEqual(["cat@test.dev"]); // bounce fails, ann and bob are not sent again
    expect(testOutbox[0].text).not.toContain("unsubscribe");
    const done = await prisma.emailCampaign.findUniqueOrThrow({ where: { id: c.id } });
    expect(done).toMatchObject({ status: "sent", sentCount: 2, failedCount: 2 });
  });

  it("stops at the daily limit, and carries on when there's room again", async () => {
    await prisma.emailLog.deleteMany({});
    testOutbox.length = 0;
    process.env.CAMPAIGN_DAILY_LIMIT = "2";
    try {
      const c = await prisma.emailCampaign.create({
        data: { subject: "News", body: "Three people get this.", kind: "service", audience: { userIds: [await idOf("ann@test.dev"), await idOf("bob@test.dev"), await idOf("cat@test.dev")] }, status: "sending", total: 3, createdById: "x", createdByEmail: "ops@test.dev" },
      });
      const run = runCampaign(c.id);
      await expect.poll(() => testOutbox.length).toBe(2);
      await new Promise((r) => setTimeout(r, 300));
      expect(testOutbox).toHaveLength(2);
      expect((await prisma.emailCampaign.findUniqueOrThrow({ where: { id: c.id } })).status).toBe("sending");
      // a day later
      await prisma.emailLog.updateMany({ data: { createdAt: new Date(Date.now() - 25 * 3600_000) } });
      await run;
      expect(testOutbox).toHaveLength(3);
      expect((await prisma.emailCampaign.findUniqueOrThrow({ where: { id: c.id } })).status).toBe("sent");
    } finally {
      delete process.env.CAMPAIGN_DAILY_LIMIT;
    }
  });

  it("the unsubscribe link works only with its token; the account page can turn news back on", async () => {
    const ann = await idOf("ann@test.dev");
    expect((await request(app).post("/api/public/unsubscribe").send({ u: ann, t: "nope" })).status).toBe(400);
    expect((await request(app).post("/api/public/unsubscribe").send({ u: ann, t: unsubscribeToken(ann) })).status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ann } })).marketingOptOut).toBe(true);
    expect((await as(customer).get("/api/account/news-emails")).body.enabled).toBe(false);
    await as(customer).put("/api/account/news-emails", { enabled: true });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ann } })).marketingOptOut).toBe(false);
  });

  it("support can email one customer; it's in the email log and the admin log", async () => {
    testOutbox.length = 0;
    const bob = await idOf("bob@test.dev");
    expect((await as(support).post(`/api/admin/users/${bob}/email`, { subject: "Your ticket", body: "Hi {{name}}, it's fixed." })).status).toBe(200);
    expect(testOutbox[0]).toMatchObject({ to: "bob@test.dev", text: "Hi Bob, it's fixed." });
    const bounce = await idOf("bounce@test.dev");
    expect((await as(support).post(`/api/admin/users/${bounce}/email`, { subject: "Hello", body: "Are you there?" })).status).toBe(502);
    const log = await as(support).get(`/api/admin/email-log?type=direct`);
    expect(log.body.items).toHaveLength(2);
    expect(await prisma.adminAuditLog.count({ where: { action: "user.send-email" } })).toBe(1);
    expect((await as(support).post("/api/admin/emails", { subject: "Nope", body: "Support can't send campaigns." })).status).toBe(403);
  });
});

describe.skipIf(!hasTestDb)("CSV export", () => {
  it("follows the list's filters, makes formulas harmless, and is logged", async () => {
    await resetDb();
    await createUser("=cmd@test.dev");
    await createUser("plain@test.dev");
    await prisma.user.update({ where: { email: "plain@test.dev" }, data: { suspendedAt: new Date() } });
    await givePlan("plain@test.dev", "business");
    const admin = await staff("root@test.dev", "SUPER_ADMIN");
    const finance = await staff("money@test.dev", "FINANCE");

    const all = await as(admin).get("/api/admin/export/users");
    expect(all.status).toBe(200);
    expect(all.headers["content-type"]).toContain("text/csv");
    expect(all.headers["content-disposition"]).toContain("dicelogin-users-");
    const lines = all.text.replace(/^﻿/, "").trim().split("\r\n");
    expect(lines[0]).toBe("id,email,role,verified,blocked,two_step,profiles,plan,joined");
    expect(lines).toHaveLength(5); // header + 4 accounts
    expect(all.text).toContain(",'=cmd@test.dev,");

    const blocked = await as(admin).get("/api/admin/export/users?status=blocked");
    const rows = blocked.text.trim().split("\r\n").slice(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain("plain@test.dev");
    expect(rows[0]).toContain(",business,");

    expect((await as(finance).get("/api/admin/export/users")).status).toBe(403);
    const subs = await as(finance).get("/api/admin/export/subscriptions");
    expect(subs.text.trim().split("\r\n")).toHaveLength(2);
    expect((await as(admin).get("/api/admin/export/nothing")).status).toBe(404);

    const log = await prisma.adminAuditLog.findFirstOrThrow({ where: { action: "export.users" }, orderBy: { createdAt: "desc" } });
    expect(log.details).toMatchObject({ rows: 1, status: "suspended" });
  });
});
