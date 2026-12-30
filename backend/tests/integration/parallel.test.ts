import { beforeEach, describe, expect, it, vi } from "vitest";

// no real email in tests
vi.mock("../../src/shared/utils/sendEmail.js", async (orig) => ({
  ...(await orig<object>()),
  sendEmail: async () => undefined,
  sendSecurityEmail: async () => undefined,
  sendInviteEmail: async () => undefined,
  sendNoticeEmail: async () => undefined,
}));

import { as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, resetDb, setLaunchPromo, type Session } from "./helpers.js";
import { markInvoicePaid, refundInvoice } from "../../src/modules/billing/billing.service.js";
import { creditBalance, referralTotals } from "../../src/modules/billing/referral.service.js";
import { createStaffInvoice } from "../../src/modules/billing/sales.service.js";

// Requests sent at the same moment must not get past a limit that each of them alone respects.

const times = <T>(n: number, fn: (i: number) => Promise<T>) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));
const statuses = (rs: { status: number }[], status: number) => rs.filter((r) => r.status === status).length;
const DAY = 86_400_000;

describe.skipIf(!hasTestDb)("many requests at once", () => {
  let ann: Session;
  let annId = "";
  let bob: Session;
  let bobId = "";
  const checkout = (s: Session, coupon?: string) => as(s).post("/api/billing/checkout", { planId: "business", interval: "month", ...(coupon ? { coupon } : {}) });
  const newProfile = (s: Session, name: string) => as(s).post("/api/profiles", { ...baseProfile, name });
  const profilesOf = (userId: string) => prisma.profile.count({ where: { userId, deletedAt: null } });

  beforeEach(async () => {
    await resetDb();
    await setLaunchPromo(false);
    await createUser("ann@test.dev");
    await createUser("bob@test.dev");
    [ann, bob] = [await login("ann@test.dev"), await login("bob@test.dev")];
    annId = (await prisma.user.findUniqueOrThrow({ where: { email: "ann@test.dev" } })).id;
    bobId = (await prisma.user.findUniqueOrThrow({ where: { email: "bob@test.dev" } })).id;
  });

  it("creating and restoring profiles stops at the plan's limit", async () => {
    const made = await times(20, (i) => newProfile(ann, `P${i}`));
    expect(statuses(made, 201)).toBe(5);
    expect(statuses(made, 403)).toBe(15);
    expect(await profilesOf(annId)).toBe(5);

    // 4 of them in the trash, 3 new ones: only 1 can come back
    const ids = (await prisma.profile.findMany({ where: { userId: annId }, select: { id: true }, take: 4 })).map((p) => p.id);
    await prisma.profile.updateMany({ where: { id: { in: ids } }, data: { deletedAt: new Date() } });
    for (let i = 0; i < 3; i++) expect((await newProfile(ann, `N${i}`)).status).toBe(201);
    const back = await Promise.all(ids.map((id) => as(ann).post("/api/profiles/trash/restore", { ids: [id] })));
    expect(statuses(back, 200)).toBe(1);
    expect(await profilesOf(annId)).toBe(5);
  });

  it("profiles of an accepted transfer count while they are on their way", async () => {
    for (let i = 0; i < 2; i++) await newProfile(bob, `B${i}`);
    for (let i = 0; i < 3; i++) await newProfile(ann, `A${i}`);
    const profileIds = (await prisma.profile.findMany({ where: { userId: bobId }, select: { id: true } })).map((p) => p.id);
    await prisma.profileTransfer.create({
      data: { fromUserId: bobId, toUserId: annId, fromEmail: "bob@test.dev", toEmail: "ann@test.dev", profileIds, profiles: [], status: "moving", expiresAt: new Date(Date.now() + DAY) },
    });
    expect((await newProfile(ann, "one too many")).body.error.code).toBe("PLAN_LIMIT_PROFILES");
  });

  it("inviting stops at the plan's limit; the same person twice is refused politely", async () => {
    await givePlan("ann@test.dev", "business");
    // Business includes no members: these are add-ons
    const memberLimit = 3;
    await prisma.subscription.update({ where: { userId: annId }, data: { extraMembers: memberLimit } });
    const invite = (email: string) => as(ann).post("/api/team/members", { email, role: "MEMBER", groupIds: [] });
    const same = await times(3, () => invite("same@test.dev"));
    expect(same.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    const sent = await times(memberLimit + 4, (i) => invite(`m${i}@test.dev`));
    expect(statuses(sent, 201)).toBe(memberLimit - 1);
    expect(await prisma.teamMember.count({ where: { ownerId: annId } })).toBe(memberLimit);
  });

  it("checkout leaves one open invoice, with staff making one too", async () => {
    const made = await Promise.all([
      ...Array.from({ length: 6 }, () => checkout(ann).then((r) => r.status)),
      createStaffInvoice({ userId: annId, planId: "business", interval: "month", extraProfiles: 0, extraMembers: 0, note: "" }, bobId).then(() => 201),
    ]);
    expect(made).toEqual(Array(7).fill(201));
    expect(await prisma.invoice.groupBy({ by: ["status"], where: { userId: annId }, _count: true, orderBy: { status: "asc" } })).toEqual([
      { status: "open", _count: 1 },
      { status: "void", _count: 6 },
    ]);
  });

  it("a wrong coupon or a payment being checked leaves the open invoice alone", async () => {
    const { invoice } = (await checkout(ann)).body;
    expect((await checkout(ann, "WRONG")).status).toBe(400);
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).status).toBe("open");
    const method = await prisma.paymentMethod.create({ data: { coin: "USDT", network: "TRC20", address: "T-test" } as never });
    await prisma.paymentSubmission.create({
      data: { invoiceId: invoice.id, userId: annId, methodId: method.id, coin: "USDT", network: "TRC20", address: "T-test", txId: "a".repeat(64), screenshotType: "image/png" } as never,
    });
    expect((await checkout(ann)).body.error.code).toBe("PAYMENT_PENDING");
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).status).toBe("open");
  });

  it("a coupon for one customer goes to one, also before it's paid", async () => {
    await prisma.coupon.create({ data: { code: "ONCE", percentOff: 50, maxRedemptions: 1 } });
    const made = await Promise.all([checkout(ann, "ONCE"), checkout(bob, "ONCE")]);
    expect(made.map((r) => r.status).sort()).toEqual([201, 400]);
    const [winner, loser] = made[0].status === 201 ? [ann, bob] : [bob, ann];
    // the one who has it can choose again with it; the other one can't
    const again = await checkout(winner, "ONCE");
    expect(again.status).toBe(201);
    expect((await as(loser).post("/api/billing/coupon", { planId: "business", interval: "month", coupon: "ONCE" })).status).toBe(400);
    await markInvoicePaid(again.body.invoice.id, "tx-1");
    expect((await checkout(loser, "ONCE")).status).toBe(400);
    expect((await prisma.coupon.findUniqueOrThrow({ where: { code: "ONCE" } })).redemptions).toBe(1);
  });

  it("an invoice left unpaid for a day gives its coupon to the next customer, unless its payment is on the way", async () => {
    await prisma.coupon.create({ data: { code: "ONCE", percentOff: 50, maxRedemptions: 1 } });
    const { invoice } = (await checkout(ann, "ONCE")).body;
    await prisma.invoice.update({ where: { id: invoice.id }, data: { createdAt: new Date(Date.now() - 2 * DAY) } });
    const page = await prisma.gatewayPayment.create({
      data: { invoiceId: invoice.id, provider: "test", providerRef: "r1", orderId: "o1", url: "https://pay.test", amount: invoice.total, expiresAt: new Date(Date.now() + DAY) },
    });
    expect((await checkout(bob, "ONCE")).status).toBe(400);
    await prisma.gatewayPayment.update({ where: { id: page.id }, data: { status: "expired" } });

    expect((await as(bob).post("/api/billing/coupon", { planId: "business", interval: "month", coupon: "ONCE" })).status).toBe(200);
    expect((await checkout(bob, "ONCE")).status).toBe(201);
    // cancelled, so it can't be paid at the old price any more
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).status).toBe("void");
    await expect(markInvoicePaid(invoice.id, "late")).rejects.toMatchObject({ code: "INVOICE_NOT_OPEN" });
  });

  it("a refund takes a waiting reward off the waiting credit only", async () => {
    await prisma.user.update({ where: { id: bobId }, data: { referredById: annId } });
    await prisma.creditEntry.create({ data: { userId: annId, amount: 1000, kind: "manual" } });
    const { invoice } = (await checkout(bob)).body;
    await markInvoicePaid(invoice.id, "tx-1");
    const reward = Math.floor(invoice.total * 0.2);
    expect(await creditBalance(annId)).toEqual({ available: 1000, waiting: reward });
    await refundInvoice(invoice.id, false);
    expect(await creditBalance(annId)).toEqual({ available: 1000, waiting: 0 });
    expect(await referralTotals()).toMatchObject({ creditGiven: 0, creditWaiting: 0 });
    // after the hold both have passed: still the same
    await prisma.creditEntry.updateMany({ where: { invoiceId: invoice.id }, data: { availableAt: new Date(Date.now() - 1000) } });
    expect(await creditBalance(annId)).toEqual({ available: 1000, waiting: 0 });
  });
});
