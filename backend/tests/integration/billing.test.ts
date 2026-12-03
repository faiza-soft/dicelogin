import { beforeAll, describe, expect, it } from "vitest";
import { app, as, baseProfile, createUser, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";

const staff = async (email: string, role: "FINANCE" | "SUPPORT" | "SUPER_ADMIN"): Promise<Session> => {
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

describe.skipIf(!hasTestDb)("billing and plan limits", () => {
  let buyer: Session;
  let finance: Session;
  let support: Session;
  let root: Session;

  beforeAll(async () => {
    await resetDb();
    await createUser("buyer@test.dev");
    await createUser("friend@test.dev");
    buyer = await login("buyer@test.dev");
    finance = await staff("finance@test.dev", "FINANCE");
    support = await staff("support@test.dev", "SUPPORT");
    root = await staff("root@test.dev", "SUPER_ADMIN");
  });

  const pc = { deviceId: "pc1-aaaaaaaaaaaa", deviceName: "OFFICE-PC" };
  let firstProfile: string;

  it("lists public plans without signing in (Free isn't sold)", async () => {
    const res = await request(app).get("/api/public/plans");
    expect(res.status).toBe(200);
    expect(res.body.plans.map((p: { id: string }) => p.id)).toEqual(["solo", "pro", "team", "business"]);
    expect(res.body.plans.map((p: { priceMonthly: number }) => p.priceMonthly)).toEqual([700, 2500, 5900, 14900]);
    expect(res.body.launchPromoUntil).toBe("2099-01-01T00:00:00.000Z");
  });

  it("during the launch offer: unlimited, every feature, nothing to buy", async () => {
    for (let i = 0; i < 6; i++) {
      const made = await as(buyer).post("/api/profiles", { ...baseProfile, name: `P${i}` });
      expect(made.status).toBe(201);
      firstProfile ??= made.body.profile.id;
    }
    expect((await as(buyer).post(`/api/profiles/${firstProfile}/lock`, pc)).status).toBe(200);
    const b = await as(buyer).get("/api/billing");
    expect(b.body.plan).toMatchObject({ id: "launch", profileLimit: 1_000_000 });
    expect(b.body.launchPromoUntil).toBe("2099-01-01T00:00:00.000Z");
    const buy = await as(buyer).post("/api/billing/checkout", { planId: "pro", interval: "month" });
    expect(buy.body.error.code).toBe("LAUNCH_PROMO");
    // the API is on during the offer
    expect((await as(buyer).post("/api/api-keys", { name: "k", scopes: ["profiles:read"] })).status).toBe(201);
  });

  it("only a super admin ends the offer; then a plan is needed to create or open profiles", async () => {
    expect((await as(finance).put("/api/admin/billing/launch-promo", { until: null })).status).toBe(403);
    expect((await as(root).get("/api/admin/billing/launch-promo")).body).toMatchObject({ active: true });
    const end = await as(root).put("/api/admin/billing/launch-promo", { until: null });
    expect(end.body).toMatchObject({ until: null, active: false });

    const seventh = await as(buyer).post("/api/profiles", { ...baseProfile, name: "P7" });
    expect(seventh.status).toBe(403);
    expect(seventh.body.error.code).toBe("PLAN_LIMIT_PROFILES");
    const open = await as(buyer).post(`/api/profiles/${firstProfile}/lock`, pc);
    expect(open.status).toBe(402);
    expect(open.body.error.code).toBe("PLAN_REQUIRED");
    const invite = await as(buyer).post("/api/team/members", { email: "friend@test.dev", role: "MEMBER", groupIds: [] });
    expect(invite.body.error.code).toBe("PLAN_LIMIT_MEMBERS");

    const overview = await as(buyer).get("/api/billing");
    expect(overview.body.plan.id).toBe("free");
    expect(overview.body.launchPromoUntil).toBeNull();
    expect(overview.body.usage.profiles).toBe(6);
  });

  it("coupons: checked, applied, and counted only when paid", async () => {
    expect((await as(support).post("/api/admin/billing/coupons", { code: "nope10", percentOff: 10 })).status).toBe(403);
    const made = await as(finance).post("/api/admin/billing/coupons", { code: "launch20", percentOff: 20, maxRedemptions: 1 });
    expect(made.status).toBe(201);
    expect(made.body.coupon.code).toBe("LAUNCH20");

    const bad = await as(buyer).post("/api/billing/coupon", { planId: "team", interval: "month", coupon: "WRONG" });
    expect(bad.status).toBe(400);
    const ok = await as(buyer).post("/api/billing/coupon", { planId: "team", interval: "month", coupon: "launch20" });
    expect(ok.body).toMatchObject({ subtotal: 5900, discount: 1180, total: 4720 });
  });

  it("checkout makes one open invoice; paying it starts the plan", async () => {
    const first = await as(buyer).post("/api/billing/checkout", { planId: "solo", interval: "month" });
    expect(first.status).toBe(201);
    const second = await as(buyer).post("/api/billing/checkout", { planId: "team", interval: "month", coupon: "LAUNCH20" });
    expect(second.body.invoice.total).toBe(4720);
    // the earlier open invoice was voided
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: first.body.invoice.id } })).status).toBe("void");

    // customers can't pay their own invoice; support can't either
    expect((await as(buyer).post(`/api/admin/billing/invoices/${second.body.invoice.id}/paid`, { reference: "x" })).status).toBe(404);
    expect((await as(support).post(`/api/admin/billing/invoices/${second.body.invoice.id}/paid`, { reference: "TRX1" })).status).toBe(403);

    const paid = await as(finance).post(`/api/admin/billing/invoices/${second.body.invoice.id}/paid`, { reference: "TRX-123" });
    expect(paid.status).toBe(200);
    expect(paid.body.subscription.planId).toBe("team");
    expect((await prisma.coupon.findUniqueOrThrow({ where: { code: "LAUNCH20" } })).redemptions).toBe(1);
    // paying twice is refused
    expect((await as(finance).post(`/api/admin/billing/invoices/${second.body.invoice.id}/paid`, { reference: "TRX-123" })).status).toBe(400);

    // limits went up, and profiles open again
    expect((await as(buyer).post("/api/profiles", { ...baseProfile, name: "P6" })).status).toBe(201);
    expect((await as(buyer).post(`/api/profiles/${firstProfile}/lock`, pc)).status).toBe(200);
    expect((await as(buyer).post("/api/team/members", { email: "friend@test.dev", role: "MEMBER", groupIds: [] })).status).toBe(201);
    const overview = await as(buyer).get("/api/account/overview");
    expect(overview.body.workspace.plan).toMatchObject({ id: "team", profileLimit: 1000, memberLimit: 10 });

    // the coupon is used up
    const used = await as(buyer).post("/api/billing/coupon", { planId: "team", interval: "month", coupon: "LAUNCH20" });
    expect(used.status).toBe(400);
  });

  it("paying the same plan again extends it from the current end", async () => {
    const before = await prisma.subscription.findFirstOrThrow({ where: { user: { email: "buyer@test.dev" } } });
    const inv = await as(buyer).post("/api/billing/checkout", { planId: "team", interval: "month" });
    await as(finance).post(`/api/admin/billing/invoices/${inv.body.invoice.id}/paid`, { reference: "TRX-2" });
    const after = await prisma.subscription.findFirstOrThrow({ where: { user: { email: "buyer@test.dev" } } });
    expect(after.currentPeriodEnd.getTime()).toBeGreaterThan(before.currentPeriodEnd.getTime() + 27 * 86400000);
  });

  it("cancel keeps the plan until the period ends; resume undoes it", async () => {
    expect((await as(buyer).post("/api/billing/cancel")).status).toBe(200);
    let b = await as(buyer).get("/api/billing");
    expect(b.body.plan.id).toBe("team");
    expect(b.body.subscription.cancelAtPeriodEnd).toBe(true);
    await as(buyer).post("/api/billing/resume");
    b = await as(buyer).get("/api/billing");
    expect(b.body.subscription.cancelAtPeriodEnd).toBe(false);
  });

  it("an expired subscription falls back to Free (existing profiles stay)", async () => {
    await prisma.subscription.updateMany({ where: { user: { email: "buyer@test.dev" } }, data: { currentPeriodEnd: new Date(Date.now() - 1000) } });
    const b = await as(buyer).get("/api/billing");
    expect(b.body.plan.id).toBe("free");
    expect(b.body.usage.profiles).toBe(7);
    expect((await as(buyer).post("/api/profiles", { ...baseProfile, name: "P7" })).status).toBe(403);
    expect((await as(buyer).post(`/api/profiles/${firstProfile}/lock`, pc)).body.error.code).toBe("PLAN_REQUIRED");
  });

  it("refund marks the invoice and can end the plan; everything is in the admin log", async () => {
    const userId = (await prisma.user.findUniqueOrThrow({ where: { email: "buyer@test.dev" } })).id;
    const set = await as(finance).put(`/api/admin/billing/subscriptions/${userId}`, {
      planId: "business",
      interval: "year",
      periodEnd: new Date(Date.now() + 30 * 86400000).toISOString(),
      note: "goodwill",
    });
    expect(set.status).toBe(200);
    expect((await as(buyer).get("/api/billing")).body.plan.id).toBe("business");

    const paidInvoice = await prisma.invoice.findFirstOrThrow({ where: { userId, status: "paid" } });
    const refund = await as(finance).post(`/api/admin/billing/invoices/${paidInvoice.id}/refund`, { endSubscription: true });
    expect(refund.status).toBe(200);
    expect((await as(buyer).get("/api/billing")).body.plan.id).toBe("free");

    const log = await as(root).get("/api/admin/log");
    const actions = log.body.items.map((i: { action: string }) => i.action);
    expect(actions).toEqual(expect.arrayContaining(["invoice.paid", "invoice.refund", "subscription.set", "coupon.create"]));

    const summary = await as(finance).get("/api/admin/billing/summary");
    expect(summary.status).toBe(200);
    expect(summary.body).toHaveProperty("mrr");
  });

  it("only a super admin edits plans, and Free stays free", async () => {
    expect((await as(finance).patch("/api/admin/billing/plans/solo", { priceMonthly: 1000 })).status).toBe(403);
    expect((await as(root).patch("/api/admin/billing/plans/solo", { priceMonthly: 1000 })).status).toBe(200);
    expect((await as(root).patch("/api/admin/billing/plans/free", { priceMonthly: 500 })).status).toBe(400);
  });
});
