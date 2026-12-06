import { beforeAll, describe, expect, it } from "vitest";
import { app, as, createUser, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";

const staffLogin = async (email: string, role: "ADMIN" | "SUPPORT"): Promise<Session> => {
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

// 1×1 PNG
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe.skipIf(!hasTestDb)("website content", () => {
  let admin: Session;
  let support: Session;
  let customer: Session;

  beforeAll(async () => {
    await resetDb();
    admin = await staffLogin("admin@test.dev", "ADMIN");
    support = await staffLogin("support@test.dev", "SUPPORT");
    await createUser("customer@test.dev");
    customer = await login("customer@test.dev");
  });

  it("only admins write content", async () => {
    expect((await as(customer).get("/api/admin/content")).status).toBe(404);
    expect((await as(support).get("/api/admin/content")).status).toBe(403);
    expect((await as(admin).get("/api/admin/content")).status).toBe(200);
  });

  it("drafts stay private, published pages and hidden slugs are public", async () => {
    const draft = await as(admin).post("/api/admin/content", { kind: "blog", slug: "hello-world", title: "Hello", body: "# Hi" });
    expect(draft.status).toBe(201);
    expect((await request(app).get("/api/public/content/blog")).body.pages).toHaveLength(0);

    const pub = await as(admin).put(`/api/admin/content/${draft.body.page.id}`, { ...draft.body.page, status: "published" });
    expect(pub.status).toBe(200);
    await as(admin).post("/api/admin/content", { kind: "blog", slug: "old-post", title: "Old", status: "hidden" });

    const list = await request(app).get("/api/public/content/blog");
    expect(list.body.pages.map((p: { slug: string }) => p.slug)).toEqual(["hello-world"]);
    expect(list.body.pages[0].body).toBe("# Hi");
    expect(list.body.hidden).toEqual(["old-post"]);
    expect((await request(app).get("/api/public/content/secrets")).status).toBe(404);
  });

  it("checks addresses", async () => {
    expect((await as(admin).post("/api/admin/content", { kind: "blog", slug: "hello-world", title: "Again" })).status).toBe(409);
    expect((await as(admin).post("/api/admin/content", { kind: "blog", slug: "Bad Slug!", title: "Bad" })).status).toBe(400);
    expect((await as(admin).post("/api/admin/content", { kind: "legal", slug: "pricing", title: "Clash" })).status).toBe(400);
    expect((await as(admin).post("/api/admin/content", { kind: "blog", slug: "x", title: "Cover", cover: "javascript:alert(1)" })).status).toBe(400);
  });

  it("uploads pictures and serves them to the website", async () => {
    expect((await as(admin).post("/api/admin/content/media", { name: "x", data: "data:image/svg+xml;base64,PHN2Zz4=" })).status).toBe(400);
    const up = await as(admin).post("/api/admin/content/media", { name: "dot", data: PNG });
    expect(up.status).toBe(201);
    const img = await request(app).get(`/api/public/media/${up.body.media.id}`);
    expect(img.status).toBe(200);
    expect(img.headers["content-type"]).toBe("image/png");
    expect(img.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect((await as(admin).delete(`/api/admin/content/media/${up.body.media.id}`)).status).toBe(200);
    expect((await request(app).get(`/api/public/media/${up.body.media.id}`)).status).toBe(404);
  });

  it("staff put blog posts in order; the website gets it", async () => {
    expect((await request(app).get("/api/public/content/blog")).body.order).toEqual([]);
    const logged = await prisma.adminAuditLog.count({ where: { action: "content.order" } });
    expect((await as(support).put("/api/admin/content/order/blog", { slugs: ["a"] })).status).toBe(403);
    expect((await as(admin).put("/api/admin/content/order/docs", { slugs: ["a"] })).status).toBe(400);
    expect((await as(admin).put("/api/admin/content/order/blog", { slugs: ["Bad Slug"] })).status).toBe(400);

    const saved = await as(admin).put("/api/admin/content/order/blog", { slugs: ["hello-world", "built-in-post", "hello-world"] });
    expect(saved.status).toBe(200);
    expect(saved.body.slugs).toEqual(["hello-world", "built-in-post"]);
    expect((await as(admin).get("/api/admin/content/order/blog")).body.slugs).toEqual(["hello-world", "built-in-post"]);
    expect((await request(app).get("/api/public/content/blog")).body.order).toEqual(["hello-world", "built-in-post"]);
    expect(await prisma.adminAuditLog.count({ where: { action: "content.order" } })).toBe(logged + 1);

    // back to newest first
    await as(admin).put("/api/admin/content/order/blog", { slugs: [] });
    expect((await request(app).get("/api/public/content/blog")).body.order).toEqual([]);
  });
});
