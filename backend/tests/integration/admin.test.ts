import { beforeAll, describe, expect, it } from "vitest";
import { app, as, createUser, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";

// Staff need 2FA: give the account a known secret, then sign in with password + code.
const staffLogin = async (email: string, role: "SUPER_ADMIN" | "ADMIN" | "SUPPORT" | "FINANCE"): Promise<Session> => {
  await createUser(email);
  const secret = generateTotpSecret();
  await prisma.user.update({
    where: { email },
    data: { role, twoFactorSecret: encryptSecret(secret), twoFactorEnabledAt: new Date() },
  });
  const first = await request(app).post("/api/auth/login").set("X-DiceLogin-Client", "desktop").send({ email, password: "Passw0rd!" });
  const done = await request(app)
    .post("/api/auth/login/2fa")
    .set("X-DiceLogin-Client", "desktop")
    .send({ ticket: first.body.ticket, code: totpAt(secret, currentStep()) });
  if (done.status !== 200) throw new Error(`staff login failed: ${JSON.stringify(done.body)}`);
  return { accessToken: done.body.accessToken, refreshToken: done.body.refreshToken, email };
};

describe.skipIf(!hasTestDb)("admin area", () => {
  let root: Session;
  let admin: Session;
  let support: Session;
  let finance: Session;
  let customer: Session;
  let customerId = "";

  beforeAll(async () => {
    await resetDb();
    root = await staffLogin("root@test.dev", "SUPER_ADMIN");
    admin = await staffLogin("admin@test.dev", "ADMIN");
    support = await staffLogin("support@test.dev", "SUPPORT");
    finance = await staffLogin("finance@test.dev", "FINANCE");
    await createUser("customer@test.dev");
    customer = await login("customer@test.dev");
    customerId = (await prisma.user.findUniqueOrThrow({ where: { email: "customer@test.dev" } })).id;
  });

  it("is invisible to customers (404)", async () => {
    expect((await as(customer).get("/api/admin/stats")).status).toBe(404);
  });

  it("staff two-step sign-in is optional until a super admin requires it", async () => {
    await createUser("no2fa@test.dev");
    await prisma.user.update({ where: { email: "no2fa@test.dev" }, data: { role: "SUPPORT" } });
    const s = await login("no2fa@test.dev");
    expect((await as(s).get("/api/admin/stats")).status).toBe(200);
    expect((await as(s).get("/api/admin/me")).body.twoFactorRequired).toBe(false);

    // only a super admin, who has it on, can require it
    expect((await as(admin).put("/api/admin/system/security", { staffTwoFactor: true })).status).toBe(403);
    expect((await as(root).put("/api/admin/system/security", { staffTwoFactor: true })).status).toBe(200);

    const res = await as(s).get("/api/admin/stats");
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("STAFF_2FA_REQUIRED");
    // while it's required, staff can't turn theirs off
    const off = await as(admin).post("/api/account/2fa/disable", { password: "Passw0rd!", code: "123456" });
    expect(off.status).toBe(403);

    expect((await as(root).put("/api/admin/system/security", { staffTwoFactor: false })).status).toBe(200);
    expect((await as(s).get("/api/admin/stats")).status).toBe(200);
  });

  it("dashboard: what waits for each role, and the money only for finance roles", async () => {
    const DAY = 24 * 60 * 60 * 1000;
    const before = (await as(admin).get("/api/admin/counts")).body.counts;
    const moneyBefore = (await as(finance).get("/api/admin/stats")).body.money;
    const supportId = (await prisma.user.findUniqueOrThrow({ where: { email: "support@test.dev" } })).id;
    const plan = await prisma.plan.findFirstOrThrow({ where: { priceMonthly: { gt: 0 } } });
    const inv = (number: string, data: Record<string, unknown>) =>
      prisma.invoice.create({
        data: { number, userId: customerId, customerEmail: "customer@test.dev", planId: plan.id, interval: "month", description: "Dash", subtotal: 1000, total: 1000, ...data },
      });
    const open = await inv("INV-DASH-OPEN", {});
    await inv("INV-DASH-PAID", { status: "paid", paidAt: new Date(), amountPaid: 900 });
    await inv("INV-DASH-OLD", { status: "paid", paidAt: new Date(Date.now() - 40 * DAY), amountPaid: 500 });
    await inv("INV-DASH-REF", { status: "refunded", paidAt: new Date(Date.now() - 50 * DAY), refundedAt: new Date(), amountPaid: 300 });
    await prisma.paymentSubmission.create({
      data: { invoiceId: open.id, userId: customerId, coin: "USDT", network: "trc20", address: "T-dash", txId: "dash-tx", screenshotType: "image/png" },
    });
    await prisma.supportTicket.create({ data: { userId: customerId, subject: "dash unassigned" } });
    await prisma.supportTicket.create({ data: { userId: customerId, subject: "dash mine", assignedToId: supportId } });
    await prisma.supportTicket.create({ data: { userId: customerId, subject: "dash closed", status: "closed" } });
    await prisma.abuseReport.create({ data: { reporterEmail: "x@test.dev", details: "dash" } });
    await prisma.clientError.create({ data: { kind: "crash", message: "dash" } });

    const after = (await as(admin).get("/api/admin/counts")).body.counts;
    expect(after.payments - before.payments).toBe(1);
    expect(after.tickets - before.tickets).toBe(2);
    expect(after.ticketsUnassigned - before.ticketsUnassigned).toBe(1);
    expect(after.abuse - before.abuse).toBe(1);
    expect(after.errors24h - before.errors24h).toBe(1);

    // each role gets only its own sections
    const sup = (await as(support).get("/api/admin/counts")).body.counts;
    expect(sup.payments).toBeUndefined();
    expect(sup.ticketsMine).toBeGreaterThanOrEqual(1);
    const fin = (await as(finance).get("/api/admin/counts")).body.counts;
    expect(Object.keys(fin)).toEqual(["payments", "leads"]);

    // money: support never sees it; finance sees 900 in and 300 refunded today; 500 (40 days ago) and 300 (paid 50 days ago) fall in the 30 days before
    const supStats = (await as(support).get("/api/admin/stats")).body;
    expect(supStats.money).toBeUndefined();
    expect(supStats.work.tickets).toBe(sup.tickets);
    const money = (await as(finance).get("/api/admin/stats")).body.money;
    expect(money.revenue).toHaveLength(30);
    expect(money.revenue30 - moneyBefore.revenue30).toBe(600);
    expect(money.revenue.at(-1).amount - moneyBefore.revenue.at(-1).amount).toBe(600);
    expect(money.revenuePrev30 - moneyBefore.revenuePrev30).toBe(800);
    expect(money.paidInvoices30 - moneyBefore.paidInvoices30).toBe(1);
    expect(money.openInvoices - moneyBefore.openInvoices).toBe(1);

    // customers can't ask
    expect((await as(customer).get("/api/admin/counts")).status).toBe(404);
  });

  it("dashboard and user list never include secrets", async () => {
    const stats = await as(finance).get("/api/admin/stats");
    expect(stats.status).toBe(200);
    expect(stats.body.users.total).toBeGreaterThanOrEqual(5);
    expect(stats.body.signups).toHaveLength(30);

    const list = await as(support).get("/api/admin/users?q=customer");
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body).toMatchObject({ total: 1, page: 1, perPage: 20, pages: 1 });

    // page numbers: every user once, across pages of 10
    const all = await as(support).get("/api/admin/users?perPage=100");
    const total = all.body.total as number;
    expect(all.body.items).toHaveLength(total);
    const p1 = await as(support).get("/api/admin/users?perPage=10&page=1");
    const last = await as(support).get(`/api/admin/users?perPage=10&page=${Math.ceil(total / 10)}`);
    expect(p1.body).toMatchObject({ total, perPage: 10, pages: Math.ceil(total / 10) });
    expect(p1.body.items).toHaveLength(Math.min(10, total));
    expect(last.body.items).toHaveLength(total - (Math.ceil(total / 10) - 1) * 10);
    expect((await as(support).get("/api/admin/users?perPage=999")).body.perPage).toBe(20);
    const detail = await as(support).get(`/api/admin/users/${customerId}`);
    expect(detail.status).toBe(200);
    const text = JSON.stringify(detail.body);
    for (const secret of ["password", "twoFactorSecret", "otp", "tokenHash"]) expect(text).not.toContain(`"${secret}"`);
  });

  it("block: only admins; the user is signed out and can't sign in; it's in the admin log", async () => {
    expect((await as(support).post(`/api/admin/users/${customerId}/block`, { reason: "abuse report" })).status).toBe(403);
    const res = await as(admin).post(`/api/admin/users/${customerId}/block`, { reason: "abuse report" });
    expect(res.status).toBe(200);
    expect(res.body.signedOut).toBeGreaterThanOrEqual(1);

    const blocked = await as(customer).get("/api/auth/devices");
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe("ACCOUNT_SUSPENDED");
    const again = await request(app).post("/api/auth/login").send({ email: "customer@test.dev", password: "Passw0rd!" });
    expect(again.status).toBe(403);
    expect(again.body.error.code).toBe("ACCOUNT_SUSPENDED");

    const log = await as(root).get("/api/admin/log");
    expect(log.body.items[0]).toMatchObject({ action: "user.block", actorEmail: "admin@test.dev", targetLabel: "customer@test.dev" });

    expect((await as(admin).post(`/api/admin/users/${customerId}/unblock`)).status).toBe(200);
    expect((await request(app).post("/api/auth/login").send({ email: "customer@test.dev", password: "Passw0rd!" })).status).toBe(200);
  });

  it("only a super admin can act on staff; nobody on themselves", async () => {
    const adminId = (await prisma.user.findUniqueOrThrow({ where: { email: "admin@test.dev" } })).id;
    const supportId = (await prisma.user.findUniqueOrThrow({ where: { email: "support@test.dev" } })).id;
    expect((await as(support).post(`/api/admin/users/${adminId}/sign-out`)).status).toBe(403);
    expect((await as(support).post(`/api/admin/users/${supportId}/sign-out`)).status).toBe(400);
  });

  it("staff management is super-admin only and keeps one super admin", async () => {
    expect((await as(admin).get("/api/admin/staff")).status).toBe(403);
    const add = await as(root).post("/api/admin/staff", { email: "customer@test.dev", role: "SUPPORT" });
    expect(add.status).toBe(201);
    expect((await as(root).get("/api/admin/staff")).body.staff.map((s: { email: string }) => s.email)).toContain("customer@test.dev");

    const back = await as(root).patch(`/api/admin/staff/${customerId}`, { role: "USER" });
    expect(back.status).toBe(200);
    const rootId = (await prisma.user.findUniqueOrThrow({ where: { email: "root@test.dev" } })).id;
    expect((await as(root).patch(`/api/admin/staff/${rootId}`, { role: "USER" })).status).toBe(400);
  });

  it("admins only see their own actions in the admin log", async () => {
    const mine = await as(admin).get("/api/admin/log");
    expect(mine.status).toBe(200);
    expect(mine.body.items.every((i: { actorEmail: string }) => i.actorEmail === "admin@test.dev")).toBe(true);
    expect((await as(support).get("/api/admin/log")).status).toBe(403);
  });
  it("site settings: admins change them, the website reads the public part", async () => {
    const empty = { x: "", facebook: "", linkedin: "", youtube: "", github: "", discord: "", telegram: "" };
    const body = {
      contactEmail: "Help@Example.com",
      alertEmail: "alerts@example.com",
      billingInstructions: "Pay in USDT, then send the TxID.",
      social: { ...empty, x: "https://x.com/dicelogin" },
    };
    expect((await as(support).put("/api/admin/system/site", body)).status).toBe(403);
    expect((await as(admin).put("/api/admin/system/site", { ...body, social: { ...empty, x: "javascript:alert(1)" } })).status).toBe(400);
    const saved = await as(admin).put("/api/admin/system/site", body);
    expect(saved.status).toBe(200);
    expect(saved.body.site.contactEmail).toBe("help@example.com");

    const pub = await request(app).get("/api/public/site");
    expect(pub.status).toBe(200);
    expect(pub.body).toMatchObject({ contactEmail: "help@example.com", social: { x: "https://x.com/dicelogin" } });
    // staff-only fields stay private
    expect(pub.body.alertEmail).toBeUndefined();
    expect(pub.body.billingInstructions).toBeUndefined();

    const billing = await as(await login("customer@test.dev")).get("/api/billing");
    expect(billing.status).toBe(200);
    expect(billing.body.paymentInstructions).toBe("Pay in USDT, then send the TxID.");
  });

  it("creates accounts, changes their email and deletes them with everything in them", async () => {
    expect((await as(support).post("/api/admin/users", { email: "made@test.dev" })).status).toBe(403);
    const made = await as(admin).post("/api/admin/users", { email: "Made@Test.dev" });
    expect(made.status).toBe(201);
    expect(made.body.temporaryPassword).toMatch(/^[\w]{4}-[\w]{4}-[\w]{4}-[\w]{4}$/);
    expect((await as(admin).post("/api/admin/users", { email: "made@test.dev" })).status).toBe(409);
    const signedIn = await request(app).post("/api/auth/login").send({ email: "made@test.dev", password: made.body.temporaryPassword });
    expect(signedIn.status).toBe(200);

    const id = made.body.user.id;
    expect((await as(admin).put(`/api/admin/users/${id}/email`, { email: "customer@test.dev" })).status).toBe(409);
    expect((await as(admin).put(`/api/admin/users/${id}/email`, { email: "renamed@test.dev" })).status).toBe(200);
    expect((await request(app).post("/api/auth/login").send({ email: "renamed@test.dev", password: made.body.temporaryPassword })).status).toBe(200);

    // some workspace data, linked and not linked to the user row
    await prisma.profileGroup.create({ data: { userId: id, name: "G" } });
    await prisma.apiKey.create({ data: { ownerId: id, name: "k", prefix: "dl_x", hash: "h".repeat(64) } });

    const del = (s: Session, body: object) =>
      request(app).delete(`/api/admin/users/${id}`).set("X-DiceLogin-Client", "desktop").set("Authorization", `Bearer ${s.accessToken}`).send(body);
    expect((await del(admin, { confirm: "renamed@test.dev" })).status).toBe(403);
    expect((await del(root, { confirm: "wrong@test.dev" })).status).toBe(400);
    expect((await del(root, { confirm: "renamed@test.dev" })).status).toBe(200);
    expect(await prisma.user.findUnique({ where: { id } })).toBeNull();
    expect(await prisma.profileGroup.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.apiKey.count({ where: { ownerId: id } })).toBe(0);

    const rootId = (await prisma.user.findUniqueOrThrow({ where: { email: "admin@test.dev" } })).id;
    const staff = await request(app).delete(`/api/admin/users/${rootId}`).set("X-DiceLogin-Client", "desktop").set("Authorization", `Bearer ${root.accessToken}`).send({ confirm: "admin@test.dev" });
    expect(staff.status).toBe(400);
  });
});
