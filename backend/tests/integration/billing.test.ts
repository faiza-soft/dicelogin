import { beforeAll, describe, expect, it } from "vitest";
import { app, as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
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

  it("lists the plans on sale without signing in: Free, Pro and Business (the old ones are hidden)", async () => {
    const res = await request(app).get("/api/public/plans");
    expect(res.status).toBe(200);
    expect(res.body.plans.map((p: { id: string }) => p.id)).toEqual(["free", "pro", "business"]);
    expect(res.body.plans[1]).toMatchObject({ priceMonthly: 300, priceYearly: 2520, profileLimit: 10, addonProfileStep: 10, maxProfiles: 100, maxMembers: 30 });
    expect(res.body.plans[2]).toMatchObject({ priceMonthly: 1800, priceYearly: 15120, profileLimit: 150, memberLimit: 3, addonProfileStep: 50, maxProfiles: 3000, maxMembers: 30 });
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
    const buy = await as(buyer).post("/api/billing/checkout", { planId: "business", interval: "month" });
    expect(buy.body.error.code).toBe("LAUNCH_PROMO");
    // the API is on during the offer
    expect((await as(buyer).post("/api/api-keys", { name: "k", scopes: ["profiles:read"] })).status).toBe(201);
  });

  it("only a super admin ends the offer; then Free's limits apply (5 profiles, just you)", async () => {
    expect((await as(finance).put("/api/admin/billing/launch-promo", { until: null })).status).toBe(403);
    expect((await as(root).get("/api/admin/billing/launch-promo")).body).toMatchObject({ active: true });
    const end = await as(root).put("/api/admin/billing/launch-promo", { until: null });
    expect(end.body).toMatchObject({ until: null, active: false });

    const seventh = await as(buyer).post("/api/profiles", { ...baseProfile, name: "P7" });
    expect(seventh.status).toBe(403);
    expect(seventh.body.error.code).toBe("PLAN_LIMIT_PROFILES");
    // the profiles made already keep opening
    expect((await as(buyer).post(`/api/profiles/${firstProfile}/unlock`, pc)).status).toBe(200);
    expect((await as(buyer).post(`/api/profiles/${firstProfile}/lock`, pc)).status).toBe(200);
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

    const bad = await as(buyer).post("/api/billing/coupon", { planId: "business", interval: "month", coupon: "WRONG" });
    expect(bad.status).toBe(400);
    const ok = await as(buyer).post("/api/billing/coupon", { planId: "business", interval: "month", coupon: "launch20" });
    expect(ok.body).toMatchObject({ subtotal: 1800, discount: 360, total: 1440 });
  });

  it("checkout makes one open invoice; paying it starts the plan", async () => {
    // the old plans can't be bought any more
    expect((await as(buyer).post("/api/billing/checkout", { planId: "team", interval: "month" })).body.error.code).toBe("PLAN_NOT_FOUND");
    // Business is sized up to its maximum; past it, it's a Custom plan
    const tooBig = await as(buyer).post("/api/billing/checkout", { planId: "business", interval: "month", extraProfiles: 2950 });
    expect(tooBig.body.error.message).toMatch(/up to 3,000 profiles.*Custom/);
    expect((await as(buyer).post("/api/billing/checkout", { planId: "business", interval: "month", extraMembers: 28 })).body.error.message).toMatch(/up to 30 team members/);

    const first = await as(buyer).post("/api/billing/checkout", { planId: "business", interval: "month" });
    expect(first.status).toBe(201);
    // 150 + 900 profiles (18 packs) and 3 + 7 members: $18 + $18 + $14, less 20%
    const second = await as(buyer).post("/api/billing/checkout", { planId: "business", interval: "month", extraProfiles: 900, extraMembers: 7, coupon: "LAUNCH20" });
    expect(second.body.invoice.total).toBe(4000);
    // the earlier open invoice was voided
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: first.body.invoice.id } })).status).toBe("void");

    // customers can't pay their own invoice; support can't either
    expect((await as(buyer).post(`/api/admin/billing/invoices/${second.body.invoice.id}/paid`, { reference: "x" })).status).toBe(404);
    expect((await as(support).post(`/api/admin/billing/invoices/${second.body.invoice.id}/paid`, { reference: "TRX1" })).status).toBe(403);

    const paid = await as(finance).post(`/api/admin/billing/invoices/${second.body.invoice.id}/paid`, { reference: "TRX-123" });
    expect(paid.status).toBe(200);
    expect(paid.body.subscription.planId).toBe("business");
    expect((await prisma.coupon.findUniqueOrThrow({ where: { code: "LAUNCH20" } })).redemptions).toBe(1);
    // paying twice is refused
    expect((await as(finance).post(`/api/admin/billing/invoices/${second.body.invoice.id}/paid`, { reference: "TRX-123" })).status).toBe(400);

    // limits went up, and profiles open again
    expect((await as(buyer).post("/api/profiles", { ...baseProfile, name: "P6" })).status).toBe(201);
    expect((await as(buyer).post(`/api/profiles/${firstProfile}/lock`, pc)).status).toBe(200);
    expect((await as(buyer).post("/api/team/members", { email: "friend@test.dev", role: "MEMBER", groupIds: [] })).status).toBe(201);
    const overview = await as(buyer).get("/api/account/overview");
    expect(overview.body.workspace.plan).toMatchObject({ id: "business", profileLimit: 1050, memberLimit: 10 });

    // the coupon is used up
    const used = await as(buyer).post("/api/billing/coupon", { planId: "business", interval: "month", coupon: "LAUNCH20" });
    expect(used.status).toBe(400);
  });

  it("paying the same plan again extends it from the current end", async () => {
    const before = await prisma.subscription.findFirstOrThrow({ where: { user: { email: "buyer@test.dev" } } });
    const inv = await as(buyer).post("/api/billing/checkout", { planId: "business", interval: "month", extraProfiles: 900, extraMembers: 7 });
    await as(finance).post(`/api/admin/billing/invoices/${inv.body.invoice.id}/paid`, { reference: "TRX-2" });
    const after = await prisma.subscription.findFirstOrThrow({ where: { user: { email: "buyer@test.dev" } } });
    expect(after.currentPeriodEnd.getTime()).toBeGreaterThan(before.currentPeriodEnd.getTime() + 27 * 86400000);
  });

  it("add-ons: more profiles and members on the running plan, paid for the time left", async () => {
    const before = await prisma.subscription.findFirstOrThrow({ where: { user: { email: "buyer@test.dev" } } });
    // only whole packs of 50
    expect((await as(buyer).post("/api/billing/addons", { extraProfiles: 930, extraMembers: 7 })).body.error.code).toBe("INVALID_ADDONS");

    // 100 more profiles (2 packs, $2) and 2 more members ($4) a month
    const quote = await as(buyer).post("/api/billing/quote", { kind: "addons", extraProfiles: 1000, extraMembers: 9 });
    expect(quote.status).toBe(200);
    // $2 + $4 a month; the period was renewed early, so a bit under two months are left
    const monthsLeft = (before.currentPeriodEnd.getTime() - Date.now()) / (30 * 86400000);
    expect(quote.body.total).toBeGreaterThan(Math.floor(600 * monthsLeft) - 2);
    expect(quote.body.total).toBeLessThanOrEqual(Math.ceil(600 * monthsLeft) + 2);

    const inv = await as(buyer).post("/api/billing/addons", { extraProfiles: 1000, extraMembers: 9 });
    expect(inv.status).toBe(201);
    expect(inv.body.invoice).toMatchObject({ kind: "addons", extraProfiles: 1000, extraMembers: 9, total: quote.body.total });
    expect((await as(finance).post(`/api/admin/billing/invoices/${inv.body.invoice.id}/paid`, { reference: "TRX-ADD" })).status).toBe(200);

    // the limits grew right away; the renewal date stayed
    const after = await prisma.subscription.findFirstOrThrow({ where: { user: { email: "buyer@test.dev" } } });
    expect(after).toMatchObject({ extraProfiles: 1000, extraMembers: 9, planId: "business" });
    expect(after.currentPeriodEnd.getTime()).toBe(before.currentPeriodEnd.getTime());
    const overview = await as(buyer).get("/api/account/overview");
    expect(overview.body.workspace.plan).toMatchObject({ profileLimit: 1150, memberLimit: 12 });

    // fewer add-ons wait for the renewal
    expect((await as(buyer).post("/api/billing/addons", { extraProfiles: 950, extraMembers: 9 })).body.error.code).toBe("ADDONS_DECREASE");

    // renewing at the same size costs the plan plus its add-ons, with nothing extra for the current period
    const renew = await as(buyer).post("/api/billing/quote", { kind: "plan", planId: "business", interval: "month", extraProfiles: 1000, extraMembers: 9 });
    expect(renew.body.subtotal).toBe(1800 + 2000 + 1800);
    expect(renew.body.lines).toHaveLength(2);
    // renewing bigger also pays the new add-ons for the time left now
    const bigger = await as(buyer).post("/api/billing/quote", { kind: "plan", planId: "business", interval: "month", extraProfiles: 1050, extraMembers: 9 });
    expect(bigger.body.lines).toHaveLength(3);
    expect(bigger.body.subtotal).toBeGreaterThan(1800 + 2100 + 1800);
  });

  it("cancel keeps the plan until the period ends; resume undoes it", async () => {
    expect((await as(buyer).post("/api/billing/cancel")).status).toBe(200);
    let b = await as(buyer).get("/api/billing");
    expect(b.body.plan.id).toBe("business");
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
    // over Free's 5: no new ones, but the existing ones still open
    expect((await as(buyer).post("/api/profiles", { ...baseProfile, name: "P8" })).status).toBe(403);
    expect((await as(buyer).post(`/api/profiles/${firstProfile}/lock`, pc)).status).toBe(200);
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

  it("someone on a plan no longer sold can still renew it, but not move to another old one", async () => {
    await givePlan("buyer@test.dev", "team");
    const renew = await as(buyer).post("/api/billing/quote", { kind: "plan", planId: "team", interval: "month" });
    expect(renew.status).toBe(200);
    expect(renew.body.subtotal).toBe(3900);
    // the billing page offers it next to the plans on sale
    expect((await as(buyer).get("/api/billing")).body.plans.map((p: { id: string }) => p.id)).toEqual(["free", "pro", "business", "team"]);
    expect((await as(buyer).post("/api/billing/quote", { kind: "plan", planId: "pro_classic", interval: "month" })).body.error.code).toBe("PLAN_NOT_FOUND");
  });

  it("only a super admin edits plans, and Free stays free", async () => {
    expect((await as(finance).patch("/api/admin/billing/plans/business", { priceMonthly: 1000 })).status).toBe(403);
    expect((await as(root).patch("/api/admin/billing/plans/business", { priceMonthly: 1000, maxProfiles: 10000 })).status).toBe(200);
    expect((await as(root).patch("/api/admin/billing/plans/free", { priceMonthly: 500 })).status).toBe(400);
    // plans outlive resetDb: put the price back so the next run starts from the real one
    await prisma.plan.update({ where: { id: "business" }, data: { priceMonthly: 1800, maxProfiles: 3000 } });
  });

  it("the yearly discount is one setting: plans on sale, add-ons and the website follow it", async () => {
    expect((await as(finance).get("/api/admin/billing/yearly-discount")).body.percent).toBe(30);
    expect((await as(finance).put("/api/admin/billing/yearly-discount", { percent: 20 })).status).toBe(403);
    expect((await as(root).put("/api/admin/billing/yearly-discount", { percent: 95 })).status).toBe(400);
    const set = await as(root).put("/api/admin/billing/yearly-discount", { percent: 20, repriceYears: true });
    expect(set.status).toBe(200);
    // twelve months less 20%: $3 → $28.80, $18 → $172.80; old plans keep their yearly price
    expect(set.body.repriced).toEqual(expect.arrayContaining([expect.objectContaining({ id: "pro", to: 2880 }), expect.objectContaining({ id: "business", to: 17280 })]));
    expect(set.body.repriced.map((r: { id: string }) => r.id)).not.toContain("team");
    const pub = await request(app).get("/api/public/plans");
    expect(pub.body.plans.find((p: { id: string }) => p.id === "pro")).toMatchObject({ priceYearly: 2880, yearlyDiscountPercent: 20 });
    // add-ons follow: 2 packs of 50 ($2 a month) for a year = 9.6 months
    const quote = await as(buyer).post("/api/billing/quote", { kind: "plan", planId: "business", interval: "year", extraProfiles: 100 });
    expect(quote.body.subtotal).toBe(17280 + 1920);
    const log = await as(root).get("/api/admin/log?action=billing.yearly-discount");
    expect(log.body.items[0].details).toMatchObject({ from: 30, to: 20 });
    // back to 30%, so the next run starts from the real prices
    await as(root).put("/api/admin/billing/yearly-discount", { percent: 30, repriceYears: true });
    expect((await prisma.plan.findUniqueOrThrow({ where: { id: "business" } })).priceYearly).toBe(15120);
  });
});
