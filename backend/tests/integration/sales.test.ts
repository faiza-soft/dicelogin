import { beforeAll, describe, expect, it } from "vitest";
import { app, as, createUser, hasTestDb, login, prisma, request, resetDb, setLaunchPromo, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";

const staff = async (email: string, role: "FINANCE" | "SUPPORT" | "SUPER_ADMIN" | "ADMIN"): Promise<Session> => {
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

const YEAR = 365 * 24 * 60 * 60 * 1000;

describe.skipIf(!hasTestDb)("sales: leads, kept prices, Custom plans, invoices by hand", () => {
  let big: Session;
  let old: Session;
  let other: Session;
  let finance: Session;
  let support: Session;
  let admin: Session;
  let root: Session;
  let bigId = "";
  let oldId = "";

  beforeAll(async () => {
    await resetDb();
    await setLaunchPromo(false);
    for (const e of ["big@test.dev", "old@test.dev", "other@test.dev"]) await createUser(e);
    big = await login("big@test.dev");
    old = await login("old@test.dev");
    other = await login("other@test.dev");
    finance = await staff("finance@test.dev", "FINANCE");
    support = await staff("support@test.dev", "SUPPORT");
    admin = await staff("admin@test.dev", "ADMIN");
    root = await staff("root@test.dev", "SUPER_ADMIN");
    bigId = (await prisma.user.findUniqueOrThrow({ where: { email: "big@test.dev" } })).id;
    oldId = (await prisma.user.findUniqueOrThrow({ where: { email: "old@test.dev" } })).id;
  });

  let leadId = "";

  it("the website sends a Custom plan request; staff see it, support only reads", async () => {
    const bad = await request(app).post("/api/public/sales-leads").send({ email: "nope" });
    expect(bad.status).toBe(400);
    const sent = await request(app)
      .post("/api/public/sales-leads")
      .send({ email: "BIG@test.dev", name: "Big Co buyer", company: "Big Co", profiles: 5000, members: 40, message: "We need 5000 profiles." });
    expect(sent.status).toBe(201);

    const list = await as(support).get("/api/admin/billing/leads?status=new");
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);
    // the account with that email is found (any case)
    expect(list.body.items[0]).toMatchObject({ company: "Big Co", profiles: 5000, members: 40, userId: bigId, status: "new" });
    leadId = list.body.items[0].id;

    expect((await as(support).patch(`/api/admin/billing/leads/${leadId}`, { status: "contacted" })).status).toBe(403);
    expect((await as(big).get("/api/admin/billing/leads")).status).toBe(404);

    const financeId = (await prisma.user.findUniqueOrThrow({ where: { email: "finance@test.dev" } })).id;
    const upd = await as(admin).patch(`/api/admin/billing/leads/${leadId}`, { status: "contacted", notes: "Called them", assignedToId: financeId });
    expect(upd.status).toBe(200);
    expect(upd.body.lead).toMatchObject({ status: "contacted", notes: "Called them", assignedTo: { email: "finance@test.dev" } });
    // leads go to staff only
    expect((await as(admin).patch(`/api/admin/billing/leads/${leadId}`, { assignedToId: bigId })).body.error.code).toBe("NOT_STAFF");
    expect((await as(finance).get("/api/admin/billing/leads?mine=1")).body.items).toHaveLength(1);
    expect((await as(admin).get("/api/admin/billing/leads?q=big%20co")).body.items).toHaveLength(1);
  });

  let customId = "";

  it("a Custom plan for one account, with its invoice; nobody else can buy it", async () => {
    const body = {
      userId: bigId,
      name: "Big Co",
      profileLimit: 5000,
      memberLimit: 40,
      syncStorageMb: 500_000,
      snapshotsKept: 30,
      apiRpm: 600,
      priceMonthly: 25000,
      priceYearly: 240000,
      features: ["5,000 profiles", "40 team members"],
      invoice: { interval: "year", note: "As agreed on the call", dueAt: new Date(Date.now() + 14 * 86400000).toISOString() },
      leadId,
    };
    expect((await as(admin).post("/api/admin/billing/custom-plans", body)).status).toBe(403);
    expect((await as(finance).post("/api/admin/billing/custom-plans", { ...body, priceMonthly: 0, priceYearly: 0 })).body.error.code).toBe("INVALID_PRICE");

    const made = await as(finance).post("/api/admin/billing/custom-plans", body);
    expect(made.status).toBe(201);
    customId = made.body.plan.id;
    expect(customId).toMatch(/^custom-/);
    expect(made.body.plan).toMatchObject({ isPublic: false, ownerId: bigId, addonProfilePrice: 0, maxProfiles: 5000 });
    expect(made.body.invoice).toMatchObject({ kind: "plan", total: 240000, interval: "year", planId: customId, note: "As agreed on the call" });
    // the lead is won and linked
    expect(await prisma.salesLead.findUniqueOrThrow({ where: { id: leadId } })).toMatchObject({ status: "won", userId: bigId });

    // not on sale
    const pub = await request(app).get("/api/public/plans");
    expect(pub.body.plans.map((p: { id: string }) => p.id)).not.toContain(customId);
    // the customer sees it as theirs, with the open invoice
    const mine = await as(big).get("/api/billing");
    expect(mine.body.plans.find((p: { id: string }) => p.id === customId)).toMatchObject({ custom: true, name: "Big Co" });
    expect(mine.body.openInvoice).toMatchObject({ total: 240000, note: "As agreed on the call" });
    // they can buy it themselves too (monthly)
    const quote = await as(big).post("/api/billing/quote", { kind: "plan", planId: customId, interval: "month" });
    expect(quote.body.total).toBe(25000);
    // nobody else can
    const theirs = await as(other).post("/api/billing/quote", { kind: "plan", planId: customId, interval: "month" });
    expect(theirs.body.error.code).toBe("PLAN_NOT_FOUND");
    expect((await as(other).get("/api/billing")).body.plans.map((p: { id: string }) => p.id)).not.toContain(customId);

    // paying it starts the Custom plan
    const inv = await prisma.invoice.findFirstOrThrow({ where: { userId: bigId, status: "open" } });
    expect((await as(finance).post(`/api/admin/billing/invoices/${inv.id}/paid`, { reference: "BANK-1" })).status).toBe(200);
    const after = await as(big).get("/api/billing");
    expect(after.body.plan).toMatchObject({ id: customId, profileLimit: 5000, memberLimit: 40 });

    const plans = await as(finance).get("/api/admin/billing/plans");
    expect(plans.body.plans.find((p: { id: string }) => p.id === customId)).toMatchObject({ subscriberCount: 1, owner: { email: "big@test.dev" } });
  });

  it("an invoice made by hand: the plan's price or one of its own; one open invoice at a time", async () => {
    const due = new Date(Date.now() + 7 * 86400000).toISOString();
    expect((await as(support).post("/api/admin/billing/invoices", { userId: oldId, planId: "pro", interval: "month" })).status).toBe(403);
    // a plan's price with add-ons
    const a = await as(finance).post("/api/admin/billing/invoices", { userId: oldId, planId: "pro", interval: "month", extraProfiles: 20, note: "First month", dueAt: due });
    expect(a.status).toBe(201);
    expect(a.body.invoice).toMatchObject({ kind: "plan", total: 300 + 200, extraProfiles: 20, note: "First month" });
    // a price of its own replaces it (the first is voided)
    const b = await as(finance).post("/api/admin/billing/invoices", { userId: oldId, planId: "business", interval: "month", amount: 1000, description: "Business at the old price" });
    expect(b.status).toBe(201);
    expect(b.body.invoice).toMatchObject({ kind: "custom", total: 1000, description: "Business at the old price" });
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: a.body.invoice.id } })).status).toBe("void");
    expect((await as(finance).post("/api/admin/billing/invoices", { userId: oldId, planId: "free", interval: "month" })).body.error.code).toBe("FREE_PLAN");
    expect((await as(finance).post("/api/admin/billing/invoices", { userId: oldId, planId: "pro", interval: "month", dueAt: new Date(Date.now() - 1000).toISOString() })).body.error.code).toBe(
      "INVALID_DATE",
    );
    // paid like a plan: Business starts
    expect((await as(finance).post(`/api/admin/billing/invoices/${b.body.invoice.id}/paid`, { reference: "OLD-1" })).status).toBe(200);
    expect((await as(old).get("/api/billing")).body.plan.id).toBe("business");

    const log = await prisma.adminAuditLog.findFirstOrThrow({ where: { action: "invoice.create" }, orderBy: { createdAt: "desc" } });
    expect(log).toMatchObject({ targetId: oldId, targetLabel: "old@test.dev" });
  });

  it("a kept price: renewing the same plan costs it until the end date; another plan drops it", async () => {
    const sub = await prisma.subscription.findUniqueOrThrow({ where: { userId: oldId } });
    const lock = { monthly: 1000, yearly: 10000, until: new Date(Date.now() + YEAR).toISOString(), reason: "Business before the price change" };
    expect((await as(admin).put(`/api/admin/billing/subscriptions/${sub.id}/price-lock`, lock)).status).toBe(403);
    expect((await as(finance).put(`/api/admin/billing/subscriptions/${sub.id}/price-lock`, { monthly: null, yearly: null })).body.error.code).toBe("INVALID_PRICE_LOCK");
    expect((await as(finance).put(`/api/admin/billing/subscriptions/${sub.id}/price-lock`, lock)).status).toBe(200);

    const month = await as(old).post("/api/billing/quote", { kind: "plan", planId: "business", interval: "month" });
    expect(month.body.lines[0]).toEqual({ label: "Business — 1 month (your kept price)", amount: 1000 });
    expect(month.body.total).toBe(1000);
    // add-ons still cost what they cost (and the days left of this month for them)
    const more = await as(old).post("/api/billing/quote", { kind: "plan", planId: "business", interval: "year", extraProfiles: 50 });
    expect(more.body.lines[0].amount).toBe(10000);
    expect(more.body.lines[1].amount).toBe(Math.round(100 * 8.4));
    // another plan: its own price
    expect((await as(old).post("/api/billing/quote", { kind: "plan", planId: "pro", interval: "month" })).body.total).toBe(300);
    // the customer sees what they keep
    expect((await as(old).get("/api/billing")).body.subscription.priceLock).toMatchObject({ monthly: 1000, yearly: 10000 });
    // MRR counts the kept price
    const summary = await as(finance).get("/api/admin/billing/summary");
    // Business at the kept 10 a month + Big Co's Custom plan, 2,400 a year
    expect(summary.body.mrr).toBe(1000 + 20000);

    // once it ends, the plan's price again
    await prisma.subscription.update({ where: { id: sub.id }, data: { priceLockUntil: new Date(Date.now() - 1000) } });
    expect((await as(old).post("/api/billing/quote", { kind: "plan", planId: "business", interval: "month" })).body.total).toBe(1800);
    expect((await as(old).get("/api/billing")).body.subscription.priceLock).toBeNull();

    // moving to another plan drops it
    await as(finance).put(`/api/admin/billing/subscriptions/${sub.id}/price-lock`, { ...lock, until: null });
    const pro = await as(finance).post("/api/admin/billing/invoices", { userId: oldId, planId: "pro", interval: "month" });
    await as(finance).post(`/api/admin/billing/invoices/${pro.body.invoice.id}/paid`, { reference: "OLD-2" });
    expect(await prisma.subscription.findUniqueOrThrow({ where: { id: sub.id } })).toMatchObject({ planId: "pro", priceMonthlyLock: null, priceYearlyLock: null });

    // taking it away
    await prisma.subscription.update({ where: { id: sub.id }, data: { priceMonthlyLock: 200 } });
    expect((await as(finance).delete(`/api/admin/billing/subscriptions/${sub.id}/price-lock`)).status).toBe(200);
    expect((await prisma.subscription.findUniqueOrThrow({ where: { id: sub.id } })).priceMonthlyLock).toBeNull();
  });

  it("keep a price for everyone on a plan now (super admins only); kept prices stay unless replaced", async () => {
    for (const e of ["b1@test.dev", "b2@test.dev"]) {
      await createUser(e);
      const u = await prisma.user.findUniqueOrThrow({ where: { email: e } });
      await prisma.subscription.create({
        data: { userId: u.id, planId: "business", interval: "month", currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + YEAR) },
      });
    }
    const b2 = await prisma.user.findUniqueOrThrow({ where: { email: "b2@test.dev" } });
    await prisma.subscription.update({ where: { userId: b2.id }, data: { priceMonthlyLock: 900 } });

    const body = { monthly: 1000, yearly: 10000, until: null, reason: "Price change" };
    expect((await as(finance).post("/api/admin/billing/plans/business/lock-current-subscribers", body)).status).toBe(403);
    const res = await as(root).post("/api/admin/billing/plans/business/lock-current-subscribers", body);
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    expect((await prisma.subscription.findUniqueOrThrow({ where: { userId: b2.id } })).priceMonthlyLock).toBe(900);
    const again = await as(root).post("/api/admin/billing/plans/business/lock-current-subscribers", { ...body, replace: true });
    expect(again.body.count).toBe(2);
    expect((await prisma.subscription.findUniqueOrThrow({ where: { userId: b2.id } })).priceMonthlyLock).toBe(1000);
  });
  it("plans: the most can't be less than included; a copy starts hidden and off; storage and API are editable", async () => {
    const bad = await as(root).patch("/api/admin/billing/plans/pro", { maxProfiles: 5 });
    expect(bad.body.error.code).toBe("INVALID_PLAN");
    expect((await as(root).patch("/api/admin/billing/plans/pro", { profileLimit: 200 })).body.error.code).toBe("INVALID_PLAN");
    // 0 = no limit is fine
    expect((await as(root).patch("/api/admin/billing/plans/pro", { maxMembers: 0 })).status).toBe(200);
    await as(root).patch("/api/admin/billing/plans/pro", { maxMembers: 30 });

    expect((await as(finance).post("/api/admin/billing/plans/business/duplicate")).status).toBe(403);
    const copy = await as(root).post("/api/admin/billing/plans/business/duplicate");
    expect(copy.status).toBe(201);
    expect(copy.body.plan).toMatchObject({ name: "Business (copy)", isPublic: false, active: false, highlight: false, priceMonthly: 1800, profileLimit: 150 });
    expect(copy.body.plan.id).toMatch(/^business-copy-[0-9a-f]{4}$/);
    // nobody can buy it, it isn't on sale
    expect((await request(app).get("/api/public/plans")).body.plans.map((p: { id: string }) => p.id)).not.toContain(copy.body.plan.id);
    expect((await as(other).post("/api/billing/quote", { kind: "plan", planId: copy.body.plan.id, interval: "month" })).body.error.code).toBe("PLAN_NOT_FOUND");
    // a copy of a Custom plan isn't allowed
    expect((await as(root).post(`/api/admin/billing/plans/${customId}/duplicate`)).body.error.code).toBe("CUSTOM_PLAN");

    const edited = await as(root).patch(`/api/admin/billing/plans/${copy.body.plan.id}`, { name: "Agency", syncStorageMb: 204800, snapshotsKept: 40, apiRpm: 900, sortOrder: 5 });
    expect(edited.body.plan).toMatchObject({ name: "Agency", syncStorageMb: 204800, snapshotsKept: 40, apiRpm: 900, sortOrder: 5 });
    await prisma.plan.delete({ where: { id: copy.body.plan.id } });
  });
});
