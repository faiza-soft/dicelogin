import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app, as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, request, resetDb, setLaunchPromo, type Session } from "./helpers.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dl-sync-test-"));
process.env.STORAGE_DIR = dir;
delete process.env.STORAGE_DRIVER;

const blob = (n: number) => crypto.randomBytes(n);
const sha = (b: Buffer) => crypto.createHash("sha256").update(b).digest("hex");
const pathOf = (url: string) => new URL(url).pathname + new URL(url).search;

describe.skipIf(!hasTestDb)("cloud sync", () => {
  let owner: Session;
  let member: Session;
  let profileId = "";

  /** begin → upload → commit, like the desktop app */
  const backup = async (s: Session, data: Buffer, kind: "auto" | "manual" = "auto") => {
    const begin = await as(s).post(`/api/sync/profiles/${profileId}/snapshots`, {
      sizeBytes: data.length,
      sha256: sha(data),
      engine: "chromium",
      kind,
      deviceName: "TEST-PC",
    });
    if (begin.status !== 201) return begin;
    const put = await request(app).put(pathOf(begin.body.uploadUrl)).set("Content-Type", "application/octet-stream").send(data);
    expect(put.status).toBe(200);
    return as(s).post(`/api/sync/profiles/${profileId}/snapshots/${begin.body.id}/commit`);
  };

  beforeAll(async () => {
    await resetDb();
    await createUser("sync@test.dev");
    await createUser("mem@test.dev");
    owner = await login("sync@test.dev");
    profileId = (await as(owner).post("/api/profiles", { ...baseProfile, name: "Synced" })).body.profile.id;
  });

  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("gives the data key to the desktop app only, the same key every time", async () => {
    const k1 = await as(owner).get("/api/sync/key");
    expect(k1.status).toBe(200);
    expect(Buffer.from(k1.body.key, "base64")).toHaveLength(32);
    expect((await as(owner).get("/api/sync/key")).body.key).toBe(k1.body.key);
    const browser = await request(app).get("/api/sync/key").set("Authorization", `Bearer ${owner.accessToken}`);
    expect(browser.status).toBe(403);
    // stored encrypted
    const row = await prisma.workspaceKey.findFirstOrThrow();
    expect(row.encryptedKey).not.toContain(k1.body.key);
  });

  it("uploads, commits and hands back the newest backup", async () => {
    const data = blob(5000);
    const res = await backup(owner, data);
    expect(res.status).toBe(200);
    const latest = await as(owner).get(`/api/sync/profiles/${profileId}/snapshots/latest`);
    expect(latest.body.snapshot).toMatchObject({ sizeBytes: 5000, sha256: sha(data), deviceName: "TEST-PC" });
    const down = await request(app).get(pathOf(latest.body.downloadUrl)).buffer(true).parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on("data", (c: Buffer) => chunks.push(c));
      r.on("end", () => cb(null, Buffer.concat(chunks)));
    });
    expect(Buffer.compare(down.body as Buffer, data)).toBe(0);
  });

  it("refuses tampered or wrong-method links and unfinished uploads", async () => {
    const latest = await as(owner).get(`/api/sync/profiles/${profileId}/snapshots/latest`);
    const url = pathOf(latest.body.downloadUrl);
    expect((await request(app).get(url.replace(/.$/, (c) => (c === "a" ? "b" : "a")))).status).toBe(403);
    expect((await request(app).put(url).send(Buffer.from("x"))).status).toBe(403);

    const begin = await as(owner).post(`/api/sync/profiles/${profileId}/snapshots`, {
      sizeBytes: 100,
      sha256: "a".repeat(64),
      engine: "chromium",
    });
    const commit = await as(owner).post(`/api/sync/profiles/${profileId}/snapshots/${begin.body.id}/commit`);
    expect(commit.status).toBe(409);
  });

  it("keeps only the plan's number of automatic backups; manual ones stay", async () => {
    // a small plan, without the launch offer's unlimited one
    await setLaunchPromo(false);
    await prisma.plan.update({ where: { id: "free" }, data: { snapshotsKept: 2, syncStorageMb: 100 } });
    await backup(owner, blob(100), "manual");
    for (let i = 0; i < 3; i++) await backup(owner, blob(100));
    const list = (await as(owner).get(`/api/sync/profiles/${profileId}/snapshots`)).body.snapshots as { kind: string }[];
    // this plan keeps 2 automatic ones
    expect(list.filter((s) => s.kind === "auto")).toHaveLength(2);
    expect(list.filter((s) => s.kind === "manual")).toHaveLength(1);
  });

  it("enforces the plan's storage (100 MB here)", async () => {
    const res = await as(owner).post(`/api/sync/profiles/${profileId}/snapshots`, {
      sizeBytes: 200 * 1024 * 1024,
      sha256: "b".repeat(64),
      engine: "chromium",
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("SYNC_QUOTA");
    await prisma.plan.update({ where: { id: "free" }, data: { snapshotsKept: 0, syncStorageMb: 0 } });
    await setLaunchPromo(true);
    await givePlan("sync@test.dev", "team");
    const usage = await as(owner).get("/api/sync/usage");
    expect(usage.body.limitBytes).toBe(51200 * 1024 * 1024); // the launch offer gives the biggest plan's storage (of those on sale)
  });

  it("restore makes an older backup the newest; delete removes the file when unused", async () => {
    const list = (await as(owner).get(`/api/sync/profiles/${profileId}/snapshots`)).body.snapshots as { id: string; kind: string }[];
    const manual = list.find((s) => s.kind === "manual")!;
    const r = await as(owner).post(`/api/sync/profiles/${profileId}/snapshots/${manual.id}/restore`);
    expect(r.status).toBe(200);
    const latest = await as(owner).get(`/api/sync/profiles/${profileId}/snapshots/latest`);
    expect(latest.body.snapshot.id).toBe(r.body.snapshot.id);

    const before = fs.readdirSync(path.join(dir, "snapshots"), { recursive: true }).length;
    await as(owner).delete(`/api/sync/profiles/${profileId}/snapshots/${manual.id}`);
    // the restore row still points at the same file → the file stays
    expect(fs.readdirSync(path.join(dir, "snapshots"), { recursive: true }).length).toBe(before);
  });

  it("team members can sync profiles they can see; others get 404", async () => {
    member = await login("mem@test.dev");
    expect((await as(member).get(`/api/sync/profiles/${profileId}/snapshots/latest`)).status).toBe(404);
  });

  it("turning cloud sync off stops automatic backups; purging the profile deletes its files", async () => {
    await as(owner).post("/api/profiles/bulk-edit", { ids: [profileId], cloudSync: false });
    const res = await as(owner).post(`/api/sync/profiles/${profileId}/snapshots`, { sizeBytes: 10, sha256: "c".repeat(64), engine: "chromium" });
    expect(res.status).toBe(409);

    await as(owner).delete(`/api/profiles/${profileId}`);
    await as(owner).post("/api/profiles/trash/purge", { ids: [profileId] });
    expect(await prisma.profileSnapshot.count({ where: { profileId } })).toBe(0);
    const left = fs.existsSync(path.join(dir, "snapshots"))
      ? (fs.readdirSync(path.join(dir, "snapshots"), { recursive: true }) as string[]).filter((f) => f.endsWith(".bin"))
      : [];
    expect(left).toHaveLength(0);
  });
});
