import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import zlib from "zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app, as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { reencryptStream } from "../../src/modules/transfer/reencrypt.js";
import { Readable } from "stream";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dl-transfer-test-"));
process.env.STORAGE_DIR = dir;
delete process.env.STORAGE_DRIVER;

const MAGIC = Buffer.from("DLS1");
const sha = (b: Buffer) => crypto.createHash("sha256").update(b).digest("hex");
const pathOf = (url: string) => new URL(url).pathname + new URL(url).search;

/** The desktop app's file format: "DLS1" | iv | AES-256-GCM(gzip(data)) | tag */
const seal = (plain: Buffer, keyB64: string) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", Buffer.from(keyB64, "base64"), iv);
  const body = Buffer.concat([c.update(zlib.gzipSync(plain)), c.final()]);
  return Buffer.concat([MAGIC, iv, body, c.getAuthTag()]);
};
const open = (file: Buffer, keyB64: string) => {
  const d = crypto.createDecipheriv("aes-256-gcm", Buffer.from(keyB64, "base64"), file.subarray(4, 16));
  d.setAuthTag(file.subarray(file.length - 16));
  return zlib.gunzipSync(Buffer.concat([d.update(file.subarray(16, file.length - 16)), d.final()]));
};

const download = (url: string) =>
  request(app)
    .get(pathOf(url))
    .buffer(true)
    .parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on("data", (c: Buffer) => chunks.push(c));
      r.on("end", () => cb(null, Buffer.concat(chunks)));
    });

describe("re-encrypting a cloud copy", () => {
  const k1 = crypto.randomBytes(32).toString("base64");
  const k2 = crypto.randomBytes(32).toString("base64");

  const run = async (file: Buffer, chunk: number, from = k1) => {
    const parts: Buffer[] = [];
    for (let i = 0; i < file.length; i += chunk) parts.push(file.subarray(i, i + chunk));
    const { stream, result } = reencryptStream(Readable.from(parts), from, k2);
    const chunks: Buffer[] = [];
    for await (const c of stream) chunks.push(c as Buffer);
    return { out: Buffer.concat(chunks), result };
  };

  it("gives the same data under the new key, whatever the chunk size", async () => {
    const plain = crypto.randomBytes(200_000);
    const file = seal(plain, k1);
    for (const size of [1, 7, 16, 17, 4096, file.length]) {
      if (size === 1 && file.length > 50_000) continue; // byte by byte is slow; 7 covers odd splits
      const { out, result } = await run(file, size);
      expect(out.length).toBe(file.length);
      expect(result.sha256).toBe(sha(out));
      expect(Buffer.compare(open(out, k2), plain)).toBe(0);
      expect(() => open(out, k1)).toThrow();
    }
  });

  it("refuses a damaged file or the wrong key", async () => {
    const file = seal(crypto.randomBytes(5000), k1);
    const bad = Buffer.from(file);
    bad[100] ^= 1;
    await expect(run(bad, 1000)).rejects.toThrow();
    await expect(run(file, 1000, k2)).rejects.toThrow();
    await expect(run(Buffer.from("nope, not a backup at all"), 5)).rejects.toThrow();
  });
});

describe.skipIf(!hasTestDb)("profile transfer", () => {
  let alice: Session; // sender
  let bob: Session; // recipient
  let eve: Session; // nobody
  let mia: Session; // a MEMBER in alice's team
  let aliceId = "";
  let withCopy = "";
  let plainOnly = "";
  let plain = Buffer.alloc(0);

  const send = (s: Session, body: Record<string, unknown>, ws?: string) =>
    as(s, ws).post("/api/transfers", { email: "bob@test.dev", profileIds: [withCopy, plainOnly], password: "Passw0rd!", ...body });

  const waitFor = async (id: string, status: string) => {
    for (let i = 0; i < 100; i++) {
      const t = await prisma.profileTransfer.findUniqueOrThrow({ where: { id } });
      if (t.status === status) return t;
      if (t.status !== "moving") throw new Error(`transfer ended ${t.status}: ${t.error}`);
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error("transfer took too long");
  };

  beforeAll(async () => {
    await resetDb();
    for (const e of ["alice@test.dev", "bob@test.dev", "eve@test.dev", "mia@test.dev"]) {
      await createUser(e);
      await givePlan(e);
    }
    alice = await login("alice@test.dev");
    bob = await login("bob@test.dev");
    eve = await login("eve@test.dev");
    mia = await login("mia@test.dev");
    aliceId = (await prisma.user.findUniqueOrThrow({ where: { email: "alice@test.dev" } })).id;

    // bob already has two profiles: the moved ones come after them
    await as(bob).post("/api/profiles", { ...baseProfile, name: "bob 1" });
    await as(bob).post("/api/profiles", { ...baseProfile, name: "bob 2" });

    const group = await as(alice).post("/api/groups", { name: "Ads" });
    withCopy = (await as(alice).post("/api/profiles", { ...baseProfile, name: "Shop", groupId: group.body.group?.id, tags: ["vip"] })).body.profile.id;
    plainOnly = (await as(alice).post("/api/profiles", { ...baseProfile, name: "Mail" })).body.profile.id;
    expect(withCopy && plainOnly).toBeTruthy();

    // a cloud copy of "Shop", sealed with alice's key like the desktop app does
    const key = (await as(alice).get("/api/sync/key")).body.key as string;
    plain = crypto.randomBytes(30_000);
    const file = seal(plain, key);
    const begin = await as(alice).post(`/api/sync/profiles/${withCopy}/snapshots`, { sizeBytes: file.length, sha256: sha(file), engine: "chromium", kind: "auto", deviceName: "ALICE-PC" });
    expect(begin.status).toBe(201);
    expect((await request(app).put(pathOf(begin.body.uploadUrl)).set("Content-Type", "application/octet-stream").send(file)).status).toBe(200);
    expect((await as(alice).post(`/api/sync/profiles/${withCopy}/snapshots/${begin.body.id}/commit`)).status).toBe(200);

    // mia is a MEMBER of alice's team
    const inv = await as(alice).post("/api/team/members", { email: "mia@test.dev", role: "MEMBER", groupIds: [] });
    expect(inv.status).toBe(201);
    const ctx = await as(mia).get("/api/team/context");
    const invitation = (ctx.body.invitations ?? [])[0];
    expect((await as(mia).post(`/api/team/invitations/${invitation.id}/accept`)).status).toBe(200);
  });

  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("needs the sender's password, a real account and an Owner or Admin", async () => {
    const wrong = await send(alice, { password: "nope" });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe("WRONG_PASSWORD");
    const nobody = await send(alice, { email: "ghost@test.dev" });
    expect(nobody.status).toBe(404);
    const self = await send(alice, { email: "alice@test.dev" });
    expect(self.status).toBe(400);
    const notMine = await send(eve, {});
    expect(notMine.status).toBe(404);
    const member = await send(mia, {}, aliceId);
    expect(member.status).toBe(403);
    expect(await prisma.profileTransfer.count()).toBe(0);
  });

  it("tells before sending which profiles have no cloud backup", async () => {
    const r = await as(alice).post("/api/transfers/check", { profileIds: [withCopy, plainOnly] });
    expect(r.status).toBe(200);
    expect(r.body.noCloudCopy).toEqual([plainOnly]);
    expect((await as(eve).post("/api/transfers/check", { profileIds: [withCopy, plainOnly] })).body.noCloudCopy).toEqual([]);
    expect((await as(mia, aliceId).post("/api/transfers/check", { profileIds: [withCopy] })).status).toBe(403);
  });

  it("holds the profiles while waiting; the sender can cancel", async () => {
    const r = await send(alice, {});
    expect(r.status).toBe(201);
    expect(r.body.transfer).toMatchObject({ status: "pending", toEmail: "bob@test.dev", withData: true });
    expect(r.body.noCloudCopy).toEqual([plainOnly]);

    const lock = await as(alice).post(`/api/profiles/${withCopy}/lock`, { deviceId: "dev-1234567890", deviceName: "ALICE-PC" });
    expect(lock.status).toBe(409);
    expect(lock.body.error.code).toBe("PROFILE_IN_TRANSFER");
    const del = await as(alice).delete(`/api/profiles/${plainOnly}`);
    expect(del.status).toBe(409);
    expect((await send(alice, {})).status).toBe(409);

    const mine = await as(alice).get("/api/transfers");
    expect(mine.body.outgoing).toHaveLength(1);
    expect(mine.body.inTransfer.sort()).toEqual([withCopy, plainOnly].sort());
    const theirs = await as(bob).get("/api/transfers");
    expect(theirs.body.waiting).toBe(1);
    expect(theirs.body.incoming[0]).toMatchObject({ fromEmail: "alice@test.dev", status: "pending" });
    expect(theirs.body.outgoing).toHaveLength(0);

    // someone else can't answer it, and bob can't cancel it
    const id = r.body.transfer.id;
    expect((await as(eve).post(`/api/transfers/${id}/accept`)).status).toBe(404);
    expect((await as(bob).post(`/api/transfers/${id}/cancel`)).status).toBe(404);

    expect((await as(alice).post(`/api/transfers/${id}/cancel`)).body.transfer.status).toBe("cancelled");
    expect((await as(bob).post(`/api/transfers/${id}/accept`)).status).toBe(409);
    expect((await as(alice).post(`/api/profiles/${withCopy}/lock`, { deviceId: "dev-1234567890", deviceName: "ALICE-PC" })).status).toBe(200);
    await prisma.profileLock.deleteMany({});
  });

  it("the recipient can decline", async () => {
    const r = await send(alice, {});
    expect((await as(bob).post(`/api/transfers/${r.body.transfer.id}/decline`)).body.transfer.status).toBe("declined");
    expect((await as(alice).get(`/api/profiles/${withCopy}`)).status).toBe(200);
  });

  it("an offer past its 7 days can't be accepted", async () => {
    const r = await send(alice, {});
    await prisma.profileTransfer.update({ where: { id: r.body.transfer.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await as(bob).post(`/api/transfers/${r.body.transfer.id}/accept`)).status).toBe(409);
    expect((await as(bob).get("/api/transfers")).body.incoming[0].status).toBe("expired");
  });

  it("on accept, moves the profiles and their cloud copy, re-encrypted for the new account", async () => {
    const aliceFiles = (await prisma.profileSnapshot.findMany({ where: { ownerId: aliceId } })).map((s) => s.storageKey);
    expect(aliceFiles).toHaveLength(1);

    const r = await send(alice, {});
    const accepted = await as(bob).post(`/api/transfers/${r.body.transfer.id}/accept`);
    expect(accepted.status).toBe(200);
    await waitFor(r.body.transfer.id, "done");

    const bobList = (await as(bob).get("/api/profiles")).body.profiles as { id: string; name: string; number: number; group: unknown; tags: string[] }[];
    const shop = bobList.find((p) => p.id === withCopy)!;
    const mail = bobList.find((p) => p.id === plainOnly)!;
    expect(shop).toBeTruthy();
    expect(mail).toBeTruthy();
    expect([shop.number, mail.number]).toEqual([3, 4]);
    expect(shop.group ?? null).toBeNull();
    expect(shop.tags).toEqual(["vip"]);
    expect((await as(alice).get(`/api/profiles/${withCopy}`)).status).toBe(404);
    expect((await as(alice).get("/api/profiles")).body.profiles).toHaveLength(0);

    // bob's cloud copy opens with bob's key and holds the same data; alice's copy is gone, file too
    const bobKey = (await as(bob).get("/api/sync/key")).body.key as string;
    const latest = await as(bob).get(`/api/sync/profiles/${withCopy}/snapshots/latest`);
    expect(latest.status).toBe(200);
    const file = (await download(latest.body.downloadUrl)).body as Buffer;
    expect(sha(file)).toBe(latest.body.snapshot.sha256);
    expect(Buffer.compare(open(file, bobKey), plain)).toBe(0);
    expect(await prisma.profileSnapshot.count({ where: { ownerId: aliceId } })).toBe(0);
    for (const k of aliceFiles) expect(fs.existsSync(path.join(dir, k))).toBe(false);

    // alice's apps learn the profiles left, to delete their browser data
    expect((await as(alice).get("/api/transfers")).body.movedAway.sort()).toEqual([withCopy, plainOnly].sort());
    expect((await as(mia, aliceId).get("/api/transfers")).body.movedAway).toHaveLength(2);
    expect((await as(mia, aliceId).get("/api/transfers")).body.outgoing).toHaveLength(0);
    // bob can open it now
    expect((await as(bob).post(`/api/profiles/${withCopy}/lock`, { deviceId: "dev-bob-1234567", deviceName: "BOB-PC" })).status).toBe(200);
    // and the audit log of both sides says so
    expect(await prisma.auditLog.count({ where: { action: "profile.transfer.accept" } })).toBe(2);
  });

  it("without browser data, only the settings move and the old copies are deleted", async () => {
    const p = (await as(alice).post("/api/profiles", { ...baseProfile, name: "Solo" })).body.profile.id as string;
    const key = (await as(alice).get("/api/sync/key")).body.key as string;
    const file = seal(crypto.randomBytes(1000), key);
    const begin = await as(alice).post(`/api/sync/profiles/${p}/snapshots`, { sizeBytes: file.length, sha256: sha(file), engine: "chromium", kind: "manual", deviceName: "ALICE-PC" });
    await request(app).put(pathOf(begin.body.uploadUrl)).set("Content-Type", "application/octet-stream").send(file);
    await as(alice).post(`/api/sync/profiles/${p}/snapshots/${begin.body.id}/commit`);

    const r = await send(alice, { profileIds: [p], withData: false });
    expect(r.body.noCloudCopy).toEqual([]);
    await as(bob).post(`/api/transfers/${r.body.transfer.id}/accept`);
    await waitFor(r.body.transfer.id, "done");
    expect(await prisma.profileSnapshot.count({ where: { profileId: p } })).toBe(0);
    expect((await as(bob).get(`/api/profiles/${p}`)).body.profile.number).toBe(5);
  });
});
