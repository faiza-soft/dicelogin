import crypto from "crypto";
import prisma from "../../database/prisma.js";
import { emitEvent } from "../automation/webhook.service.js";
import AppError from "../../shared/errors/AppError.js";
import { decryptSecret, encryptSecret } from "../../shared/utils/secretBox.js";
import fs from "fs";
import { localPath, storage } from "../../shared/storage/storage.js";
import { effectivePlan } from "../billing/billing.service.js";

// Cloud sync: encrypted snapshots of a profile's browser data.
// The desktop app asks to upload (begin) → PUTs the ciphertext to the signed URL → commits.

const MAX_SNAPSHOT_BYTES = 1024 * 1024 * 1024; // 1 GB
const PENDING_TTL_MS = 60 * 60 * 1000;
const MB = 1024 * 1024;

const snapshotSelect = {
  id: true,
  profileId: true,
  createdBy: true,
  deviceName: true,
  engine: true,
  sizeBytes: true,
  sha256: true,
  kind: true,
  note: true,
  createdAt: true,
} as const;

type Row = { sizeBytes: bigint } & Record<string, unknown>;
const out = <T extends Row>(r: T) => ({ ...r, sizeBytes: Number(r.sizeBytes) });

// ─── Workspace key ───────────────────────────────────────────

/** Random 256-bit key per workspace (created on first use). Returned base64 to the desktop app only. */
export const workspaceKey = async (ownerId: string) => {
  const row = await prisma.workspaceKey.findUnique({ where: { ownerId } });
  if (row) return decryptSecret(row.encryptedKey)!;
  const key = crypto.randomBytes(32).toString("base64");
  try {
    await prisma.workspaceKey.create({ data: { ownerId, encryptedKey: encryptSecret(key)! } });
    return key;
  } catch {
    // created at the same moment by another device — use theirs
    const again = await prisma.workspaceKey.findUniqueOrThrow({ where: { ownerId } });
    return decryptSecret(again.encryptedKey)!;
  }
};

// ─── Quota ───────────────────────────────────────────────────

/** Bytes used — restore rows share a file with their source, so each file counts once */
const usedBytes = async (ownerId: string) => {
  const rows = await prisma.profileSnapshot.findMany({ where: { ownerId }, select: { storageKey: true, sizeBytes: true } });
  const seen = new Map<string, number>();
  for (const r of rows) seen.set(r.storageKey, Number(r.sizeBytes));
  return [...seen.values()].reduce((a, b) => a + b, 0);
};

export const syncUsage = async (ownerId: string) => {
  const [{ plan }, used] = await Promise.all([effectivePlan(ownerId), usedBytes(ownerId)]);
  return {
    usedBytes: used,
    limitBytes: (plan.syncStorageMb ?? 0) * MB,
    snapshotsKept: plan.snapshotsKept ?? 0,
    driver: storage().name,
  };
};

// ─── Files ───────────────────────────────────────────────────

/** Delete the file if no snapshot row points at it any more */
const removeIfUnused = async (storageKey: string) => {
  const still = await prisma.profileSnapshot.count({ where: { storageKey } });
  if (!still) await storage().remove(storageKey).catch((err) => console.error("Snapshot delete failed:", (err as Error).message));
};

const dropRows = async (rows: { id: string; storageKey: string }[]) => {
  if (!rows.length) return;
  await prisma.profileSnapshot.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  for (const key of new Set(rows.map((r) => r.storageKey))) await removeIfUnused(key);
};

/** Uploads that never finished */
const dropStalePending = async (ownerId: string) =>
  dropRows(
    await prisma.profileSnapshot.findMany({
      where: { ownerId, status: "pending", createdAt: { lt: new Date(Date.now() - PENDING_TTL_MS) } },
      select: { id: true, storageKey: true },
    }),
  );

/** Keep the newest `kept` automatic snapshots of a profile; manual backups stay until deleted */
const prune = async (profileId: string, kept: number) => {
  const auto = await prisma.profileSnapshot.findMany({
    where: { profileId, status: "ready", kind: { in: ["auto", "restore"] } },
    select: { id: true, storageKey: true },
    orderBy: { createdAt: "desc" },
  });
  await dropRows(auto.slice(Math.max(1, kept)));
};

// ─── Snapshots ───────────────────────────────────────────────

const ownedProfile = async (ownerId: string, profileId: string) => {
  const p = await prisma.profile.findFirst({ where: { id: profileId, userId: ownerId }, select: { id: true, cloudSync: true } });
  if (!p) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
  return p;
};

const ownedSnapshot = async (ownerId: string, profileId: string, id: string) => {
  const s = await prisma.profileSnapshot.findFirst({ where: { id, profileId, ownerId } });
  if (!s) throw new AppError("Backup not found", 404, "SNAPSHOT_NOT_FOUND");
  return s;
};

export const beginSnapshot = async (
  ownerId: string,
  user: { id: string; email: string },
  profileId: string,
  input: { sizeBytes: number; sha256: string; engine: string; kind: "auto" | "manual"; deviceName: string; note?: string },
) => {
  const profile = await ownedProfile(ownerId, profileId);
  if (!profile.cloudSync && input.kind === "auto") throw new AppError("Cloud sync is off for this profile.", 409, "SYNC_OFF");
  if (input.sizeBytes > MAX_SNAPSHOT_BYTES) throw new AppError("This profile's data is larger than 1 GB and can't be backed up.", 413, "SNAPSHOT_TOO_LARGE");

  await dropStalePending(ownerId);
  const usage = await syncUsage(ownerId);
  if (usage.limitBytes <= 0) throw new AppError("Your plan doesn't include cloud sync. Upgrade to keep profiles in sync.", 403, "PLAN_NO_SYNC");
  if (usage.usedBytes + input.sizeBytes > usage.limitBytes) {
    throw new AppError(
      `Cloud storage is full (${Math.round(usage.usedBytes / MB)} of ${Math.round(usage.limitBytes / MB)} MB). Delete old backups or upgrade.`,
      403,
      "SYNC_QUOTA",
    );
  }

  const storageKey = `snapshots/${ownerId}/${profileId}/${crypto.randomUUID()}.bin`;
  const row = await prisma.profileSnapshot.create({
    data: {
      profileId,
      ownerId,
      createdById: user.id,
      createdBy: user.email,
      deviceName: input.deviceName.slice(0, 80),
      engine: input.engine === "firefox" ? "firefox" : "chromium",
      sizeBytes: BigInt(input.sizeBytes),
      sha256: input.sha256,
      storageKey,
      kind: input.kind,
      note: (input.note ?? "").slice(0, 200),
    },
    select: { id: true },
  });
  return { id: row.id, uploadUrl: storage().uploadUrl(storageKey) };
};

export const commitSnapshot = async (ownerId: string, profileId: string, id: string) => {
  const s = await ownedSnapshot(ownerId, profileId, id);
  if (s.status === "ready") return out(await prisma.profileSnapshot.findUniqueOrThrow({ where: { id }, select: snapshotSelect }));
  if (storage().name === "local") {
    const stat = await fs.promises.stat(localPath(s.storageKey)).catch(() => null);
    if (!stat || stat.size !== Number(s.sizeBytes)) throw new AppError("The upload didn't finish. Try again.", 409, "UPLOAD_INCOMPLETE");
  }
  const ready = await prisma.profileSnapshot.update({ where: { id }, data: { status: "ready", createdAt: new Date() }, select: snapshotSelect });
  const { plan } = await effectivePlan(ownerId);
  await prune(profileId, plan.snapshotsKept ?? 0);
  emitEvent(ownerId, "snapshot.created", { profileId, snapshotId: ready.id, kind: ready.kind, sizeBytes: Number(ready.sizeBytes), device: ready.deviceName });
  return out(ready);
};

export const listSnapshots = async (ownerId: string, profileId: string) => {
  await ownedProfile(ownerId, profileId);
  const rows = await prisma.profileSnapshot.findMany({
    where: { ownerId, profileId, status: "ready" },
    select: snapshotSelect,
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.map(out);
};

/** Newest backup + a download link (the desktop app restores it before opening the profile) */
export const latestSnapshot = async (ownerId: string, profileId: string) => {
  const p = await ownedProfile(ownerId, profileId);
  const s = await prisma.profileSnapshot.findFirst({
    where: { ownerId, profileId, status: "ready" },
    orderBy: { createdAt: "desc" },
  });
  if (!s) return { cloudSync: p.cloudSync, snapshot: null };
  return {
    cloudSync: p.cloudSync,
    snapshot: { id: s.id, engine: s.engine, sizeBytes: Number(s.sizeBytes), sha256: s.sha256, createdAt: s.createdAt, deviceName: s.deviceName },
    downloadUrl: storage().downloadUrl(s.storageKey),
  };
};

export const snapshotDownload = async (ownerId: string, profileId: string, id: string) => {
  const s = await ownedSnapshot(ownerId, profileId, id);
  if (s.status !== "ready") throw new AppError("This backup isn't finished.", 409, "SNAPSHOT_PENDING");
  return { downloadUrl: storage().downloadUrl(s.storageKey), sha256: s.sha256, sizeBytes: Number(s.sizeBytes) };
};

/** Make an older backup the newest one — the next open (on any computer) uses it */
export const restoreSnapshot = async (ownerId: string, user: { id: string; email: string }, profileId: string, id: string) => {
  const s = await ownedSnapshot(ownerId, profileId, id);
  if (s.status !== "ready") throw new AppError("This backup isn't finished.", 409, "SNAPSHOT_PENDING");
  const lock = await prisma.profileLock.findUnique({ where: { profileId } });
  if (lock && lock.heartbeatAt > new Date(Date.now() - 90_000)) {
    throw new AppError("Close the profile first — it's open on a computer.", 409, "PROFILE_OPEN");
  }
  const row = await prisma.profileSnapshot.create({
    data: {
      profileId,
      ownerId,
      createdById: user.id,
      createdBy: user.email,
      deviceName: s.deviceName,
      engine: s.engine,
      sizeBytes: s.sizeBytes,
      sha256: s.sha256,
      storageKey: s.storageKey,
      kind: "restore",
      status: "ready",
      note: `Restored from ${s.createdAt.toISOString()}`,
    },
    select: snapshotSelect,
  });
  return out(row);
};

export const deleteSnapshot = async (ownerId: string, profileId: string, id: string) => {
  const s = await ownedSnapshot(ownerId, profileId, id);
  await dropRows([{ id: s.id, storageKey: s.storageKey }]);
};

/** Profile deleted for good — its backups go too */
export const deleteProfileSnapshots = async (profileIds: string[]) =>
  dropRows(await prisma.profileSnapshot.findMany({ where: { profileId: { in: profileIds } }, select: { id: true, storageKey: true } }));

/** One workspace's backups of these profiles (a profile moved to another account leaves its old ones behind) */
export const deleteOwnerSnapshots = async (ownerId: string, profileIds: string[]) =>
  dropRows(await prisma.profileSnapshot.findMany({ where: { ownerId, profileId: { in: profileIds } }, select: { id: true, storageKey: true } }));
