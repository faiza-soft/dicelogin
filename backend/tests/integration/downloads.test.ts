import fs from "fs";
import path from "path";
import { beforeAll, describe, expect, it } from "vitest";
import { app, createUser, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";
import { downloadsDir } from "../../src/modules/system/downloads.js";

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

const put = (s: Session, name: string, body: Buffer) =>
  request(app)
    .put(`/api/admin/downloads/${name}`)
    .set("X-DiceLogin-Client", "desktop")
    .set("Authorization", `Bearer ${s.accessToken}`)
    .set("Content-Type", "application/octet-stream")
    .send(body);

describe.skipIf(!hasTestDb)("installer downloads", () => {
  let admin: Session;
  let support: Session;
  const name = `test-${Date.now()}.yml`;

  beforeAll(async () => {
    await resetDb();
    admin = await staffLogin("admin@test.dev", "ADMIN");
    support = await staffLogin("support@test.dev", "SUPPORT");
    await createUser("customer@test.dev");
    await login("customer@test.dev");
  });

  it("admins upload, everyone downloads, admins delete", async () => {
    expect((await put(support, name, Buffer.from("x"))).status).toBe(403);
    expect((await put(admin, "..%2Fescape.yml", Buffer.from("x"))).status).toBe(400);
    expect((await put(admin, ".hidden", Buffer.from("x"))).status).toBe(400);

    const up = await put(admin, name, Buffer.from("version: 0.1.0\n"));
    expect(up.status).toBe(201);
    expect(up.body.file.size).toBe(15);

    const got = await request(app).get(`/api/downloads/${name}`);
    expect(got.status).toBe(200);
    expect(got.text).toBe("version: 0.1.0\n");
    expect(got.headers["cache-control"]).toBe("no-cache");

    const ranged = await request(app).get(`/api/downloads/${name}`).set("Range", "bytes=0-6");
    expect(ranged.status).toBe(206);

    const list = await request(app).get("/api/admin/downloads").set("X-DiceLogin-Client", "desktop").set("Authorization", `Bearer ${admin.accessToken}`);
    expect(list.body.files.map((f: { name: string }) => f.name)).toContain(name);
    // no half-written files left behind
    expect(fs.readdirSync(downloadsDir()).some((f) => f.endsWith(".part"))).toBe(false);

    const del = await request(app).delete(`/api/admin/downloads/${name}`).set("X-DiceLogin-Client", "desktop").set("Authorization", `Bearer ${admin.accessToken}`);
    expect(del.status).toBe(200);
    expect((await request(app).get(`/api/downloads/${name}`)).status).toBe(404);
    expect(fs.existsSync(path.join(downloadsDir(), name))).toBe(false);
  });
});
