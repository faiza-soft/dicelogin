import { beforeAll, describe, expect, it } from "vitest";
import { app, as, createUser, hasTestDb, prisma, request, resetDb, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";

// Offer banners: staff (super admins and admins) add them with a start and an end; the website gets the live ones.

const staff = async (email: string, role: "ADMIN" | "FINANCE" | "SUPPORT"): Promise<Session> => {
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

const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const banner = (over: Record<string, unknown> = {}) => ({
  title: "Spring sale",
  imageUrl: "https://res.cloudinary.com/demo/image/upload/spring.jpg",
  alt: "Spring sale: 30% off every plan",
  linkUrl: "/pricing",
  placements: ["home"],
  startsAt: at(-1),
  endsAt: at(7),
  ...over,
});
const publicBanners = async (page = "") => (await request(app).get(`/api/public/banners${page ? `?page=${page}` : ""}`)).body.banners as { id: string; alt: string }[];

describe.skipIf(!hasTestDb)("offer banners", () => {
  let admin: Session;
  let finance: Session;
  let support: Session;

  beforeAll(async () => {
    await resetDb();
    admin = await staff("boss@test.dev", "ADMIN");
    finance = await staff("money@test.dev", "FINANCE");
    support = await staff("help@test.dev", "SUPPORT");
  });

  it("only super admins and admins manage them; links and dates are checked", async () => {
    expect((await as(finance).get("/api/admin/banners")).status).toBe(403);
    expect((await as(support).post("/api/admin/banners", banner())).status).toBe(403);
    expect((await request(app).get("/api/admin/banners")).status).toBe(401);

    const bad = async (over: Record<string, unknown>) => (await as(admin).post("/api/admin/banners", banner(over))).status;
    expect(await bad({ imageUrl: "javascript:alert(1)" })).toBe(400);
    expect(await bad({ linkUrl: "//evil.example/x" })).toBe(400);
    expect(await bad({ linkUrl: "ftp://files.example" })).toBe(400);
    expect(await bad({ placements: [] })).toBe(400);
    expect(await bad({ placements: ["blog"] })).toBe(400);
    expect(await bad({ endsAt: at(-2) })).toBe(400);
    expect(await bad({ alt: "" })).toBe(400);
    expect(await bad({ extra: 1 })).toBe(400);

    const ok = await as(admin).post("/api/admin/banners", banner());
    expect(ok.status).toBe(201);
    expect(ok.body.banner).toMatchObject({ title: "Spring sale", linkUrl: "/pricing", placements: ["home"], active: true, createdBy: "boss@test.dev" });
    const log = await prisma.adminAuditLog.findFirst({ where: { action: "banner.create" } });
    expect(log?.targetLabel).toBe("Spring sale");
  });

  it("the website gets only the live ones, for the page it asks about, in order", async () => {
    await prisma.offerBanner.deleteMany();
    const make = async (over: Record<string, unknown>) => (await as(admin).post("/api/admin/banners", banner(over))).body.banner.id as string;
    const home = await make({ alt: "home only", sortOrder: 5 });
    const both = await make({ alt: "both pages", placements: ["home", "pricing"], sortOrder: 1, endsAt: null });
    await make({ alt: "starts later", startsAt: at(2), endsAt: at(9) });
    await make({ alt: "already over", startsAt: at(-9), endsAt: at(-1) });
    const off = await make({ alt: "turned off", active: false });

    expect((await publicBanners("home")).map((b) => b.alt)).toEqual(["both pages", "home only"]);
    expect((await publicBanners("pricing")).map((b) => b.alt)).toEqual(["both pages"]);
    expect((await publicBanners()).map((b) => b.id)).toEqual([both, home]);
    expect((await request(app).get("/api/public/banners?page=admin")).status).toBe(400);
    // staff fields stay out of the website's copy
    expect(Object.keys((await publicBanners("home"))[0]).sort()).toEqual(["alt", "endsAt", "id", "imageUrl", "linkUrl", "mobileImageUrl", "placements"]);

    // turning one on and off, moving its end
    expect((await as(admin).patch(`/api/admin/banners/${off}`, { active: true })).status).toBe(200);
    expect((await publicBanners("home")).map((b) => b.alt)).toContain("turned off");
    expect((await as(admin).patch(`/api/admin/banners/${home}`, { endsAt: at(-0.01) })).status).toBe(200);
    expect((await publicBanners("home")).map((b) => b.alt)).not.toContain("home only");
    // an end before the saved start is refused
    expect((await as(admin).patch(`/api/admin/banners/${both}`, { endsAt: at(-5) })).status).toBe(400);
    const log = await prisma.adminAuditLog.findFirst({ where: { action: "banner.update", targetId: off } });
    expect(log?.details).toMatchObject({ changed: ["active"], to: "on" });

    expect((await as(admin).delete(`/api/admin/banners/${home}`)).status).toBe(200);
    expect((await as(admin).delete(`/api/admin/banners/${home}`)).status).toBe(404);
    expect(await prisma.adminAuditLog.count({ where: { action: "banner.delete" } })).toBe(1);
  });
});
