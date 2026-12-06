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

describe.skipIf(!hasTestDb)("release workflow (/api/ci)", () => {
  const token = "t".repeat(40);
  const name = `ci-${Date.now()}.yml`;
  const ci = (t: string | null) => {
    const r = request(app).put(`/api/ci/downloads/${name}`).set("Content-Type", "application/octet-stream");
    return t ? r.set("Authorization", `Bearer ${t}`) : r;
  };

  beforeAll(async () => {
    await resetDb();
  });

  it("is off without RELEASE_TOKEN and needs the right token", async () => {
    delete process.env.RELEASE_TOKEN;
    expect((await ci(token).send(Buffer.from("x"))).status).toBe(503);
    process.env.RELEASE_TOKEN = token;
    expect((await ci(null).send(Buffer.from("x"))).status).toBe(401);
    expect((await ci("wrong").send(Buffer.from("x"))).status).toBe(401);
    expect((await ci(`${token}x`).send(Buffer.from("x"))).status).toBe(401);
  });

  it("uploads files and lists the release; running again updates it", async () => {
    process.env.RELEASE_TOKEN = token;
    const up = await ci(token).send(Buffer.from("version: 9.9.9\n"));
    expect(up.status).toBe(201);
    expect((await request(app).get(`/api/downloads/${name}`)).text).toBe("version: 9.9.9\n");

    const add = (notes: string) =>
      request(app)
        .post("/api/ci/releases")
        .set("Authorization", `Bearer ${token}`)
        .send({ version: "9.9.9", notes, downloadUrl: "https://api.example.com/api/downloads/DiceLogin-Setup-9.9.9.exe" });
    expect((await add("First")).status).toBe(201);
    const again = await add("Second");
    expect(again.status).toBe(200);
    expect(again.body.release.notes).toBe("Second");
    expect(await prisma.appRelease.count({ where: { version: "9.9.9" } })).toBe(1);
    // the Windows link counts as the windows download
    expect(again.body.release.downloads).toEqual({ windows: "https://api.example.com/api/downloads/DiceLogin-Setup-9.9.9.exe" });

    // the Mac and Linux links are added; the Windows one stays
    const more = await request(app)
      .post("/api/ci/releases")
      .set("Authorization", `Bearer ${token}`)
      .send({ version: "9.9.9", notes: "Second", downloads: { macArm64: "https://x.dev/a.dmg", linuxDeb: "https://x.dev/a.deb", macX64: "" } });
    expect(more.status).toBe(200);
    expect(more.body.release.downloadUrl).toBe("https://api.example.com/api/downloads/DiceLogin-Setup-9.9.9.exe");
    expect(more.body.release.downloads).toEqual({
      windows: "https://api.example.com/api/downloads/DiceLogin-Setup-9.9.9.exe",
      macArm64: "https://x.dev/a.dmg",
      linuxDeb: "https://x.dev/a.deb",
    });
    const status = await request(app).get("/api/public/status?audience=web");
    expect(status.body.latest.downloads.macArm64).toBe("https://x.dev/a.dmg");
    // unknown systems are refused
    expect((await request(app).post("/api/ci/releases").set("Authorization", `Bearer ${token}`).send({ version: "9.9.9", downloads: { amiga: "https://x.dev" } })).status).toBe(400);

    const log = await prisma.adminAuditLog.findMany({ where: { actorEmail: "GitHub Actions" } });
    expect(log.map((l) => l.action).sort()).toEqual(["download.upload", "release.create", "release.update", "release.update"]);

    expect((await request(app).post("/api/ci/releases").set("Authorization", `Bearer ${token}`).send({ version: "v1" })).status).toBe(400);
    fs.rmSync(path.join(downloadsDir(), name), { force: true });
    delete process.env.RELEASE_TOKEN;
  });
});
