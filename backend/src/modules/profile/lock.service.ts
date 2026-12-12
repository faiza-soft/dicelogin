import prisma from "../../database/prisma.js";
import { assertCanOpenProfiles } from "../billing/billing.service.js";
import AppError from "../../shared/errors/AppError.js";
import { assertNotInTransfer } from "../transfer/transfer.guard.js";

// Running state — কোন profile কোন PC-তে খোলা।
// Desktop app খোলার আগে lock নেয়, খোলা থাকলে ৩০ সেকেন্ড পরপর heartbeat পাঠায়, বন্ধ হলে ছাড়ে।
// PC হঠাৎ বন্ধ / internet গেলে heartbeat থামে — ৯০ সেকেন্ড পর lock নিজে থেকেই ছাড়া ধরা হয়।

export const LOCK_TTL_MS = 90_000;

const DEVICE_ID_RE = /^[a-zA-Z0-9-]{8,64}$/;

export type DeviceInfo = { deviceId: string; deviceName: string };

export const readDevice = (body: unknown): DeviceInfo => {
  const b = (body ?? {}) as Record<string, unknown>;
  const deviceId = typeof b.deviceId === "string" ? b.deviceId : "";
  if (!DEVICE_ID_RE.test(deviceId)) throw new AppError("Unknown device.", 400, "INVALID_DEVICE");
  const deviceName =
    typeof b.deviceName === "string" && b.deviceName.trim() ? b.deviceName.trim().slice(0, 80) : "Another computer";
  return { deviceId, deviceName };
};

const isFresh = (heartbeatAt: Date) => Date.now() - heartbeatAt.getTime() < LOCK_TTL_MS;

/** List / UI-র জন্য: চালু lock (পুরনো হলে null) */
export const activeLock = (
  lock: { deviceId: string; deviceName: string; userEmail: string; startedAt: Date; heartbeatAt: Date } | null,
) =>
  lock && isFresh(lock.heartbeatAt)
    ? {
        deviceId: lock.deviceId,
        deviceName: lock.deviceName,
        userEmail: lock.userEmail,
        startedAt: lock.startedAt,
        heartbeatAt: lock.heartbeatAt,
      }
    : null;

const ownedProfile = async (userId: string, profileId: string) => {
  const profile = await prisma.profile.findFirst({
    where: { id: profileId, userId, deletedAt: null },
    select: { id: true, name: true, lock: true },
  });
  if (!profile) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
  return profile;
};

/**
 * Lock নেওয়া। অন্য PC-তে চালু থাকলে 409 (কোন PC, কখন থেকে) — force দিলে কেড়ে নেওয়া।
 * একই PC আবার চাইলে শুধু heartbeat নতুন হয়।
 */
export const acquireLock = async (
  userId: string,
  profileId: string,
  device: DeviceInfo,
  force: boolean,
  userEmail = "",
) => {
  const { lock, name } = await ownedProfile(userId, profileId);
  // every open goes through here (app, local API, remote launch): the workspace needs a plan with profiles
  await assertCanOpenProfiles(userId);
  // waiting to move to another account (or moving): not now
  await assertNotInTransfer([profileId]);
  if (lock && lock.deviceId !== device.deviceId && isFresh(lock.heartbeatAt) && !force) {
    throw new AppError(`This profile is open on ${lock.deviceName}.`, 409, "PROFILE_LOCKED", {
      deviceName: lock.deviceName,
      userEmail: lock.userEmail,
      startedAt: lock.startedAt,
    });
  }
  const now = new Date();
  const sameDevice = lock?.deviceId === device.deviceId && isFresh(lock.heartbeatAt);
  const saved = await prisma.profileLock.upsert({
    where: { profileId },
    create: { profileId, ...device, userEmail, startedAt: now, heartbeatAt: now },
    update: { ...device, userEmail, heartbeatAt: now, ...(sameDevice ? {} : { startedAt: now }) },
    select: { deviceName: true, startedAt: true },
  });
  // usage statistics: a new stretch of "open" starts (the previous one, if any, ends now)
  if (!sameDevice) {
    await prisma.profileSession.updateMany({ where: { profileId, endedAt: null }, data: { endedAt: now } });
    await prisma.profileSession.create({
      data: { ownerId: userId, profileId, profileName: name.slice(0, 120), userEmail, deviceId: device.deviceId, deviceName: device.deviceName, startedAt: now, lastSeenAt: now },
    });
  }
  // অন্য PC-র চালু lock কেড়ে নেওয়া হলো (audit log-এর জন্য)
  const tookOverFrom =
    lock && lock.deviceId !== device.deviceId && isFresh(lock.heartbeatAt)
      ? { deviceName: lock.deviceName, userEmail: lock.userEmail }
      : null;
  return { ...saved, tookOverFrom };
};

/**
 * এই PC-র চালু profile-গুলোর heartbeat; অন্য PC কেড়ে নিলে সেগুলো "lost"।
 * Device id প্রতিটা install-এর গোপন random id — অন্য team-এর profile খোলা থাকলেও চলে।
 */
export const heartbeat = async (device: DeviceInfo, profileIds: string[]) => {
  const ids = [...new Set(profileIds)].filter((id) => typeof id === "string" && id).slice(0, 500);
  if (!ids.length) return { lost: [] as string[] };
  await prisma.profileSession.updateMany({
    where: { profileId: { in: ids }, deviceId: device.deviceId, endedAt: null },
    data: { lastSeenAt: new Date() },
  });
  const { count } = await prisma.profileLock.updateMany({
    where: { profileId: { in: ids }, deviceId: device.deviceId },
    data: { heartbeatAt: new Date(), deviceName: device.deviceName },
  });
  if (count === ids.length) return { lost: [] as string[] };
  const held = await prisma.profileLock.findMany({
    where: { profileId: { in: ids }, deviceId: device.deviceId },
    select: { profileId: true },
  });
  const heldIds = new Set(held.map((h) => h.profileId));
  return { lost: ids.filter((id) => !heldIds.has(id)) };
};

/** বন্ধ হলে ছাড়া — শুধু নিজের PC-র lock (team বদলালেও) */
export const releaseLock = async (profileId: string, device: DeviceInfo) => {
  await prisma.profileLock.deleteMany({
    where: { profileId, deviceId: device.deviceId },
  });
  const now = new Date();
  await prisma.profileSession.updateMany({ where: { profileId, deviceId: device.deviceId, endedAt: null }, data: { endedAt: now, lastSeenAt: now } });
  return { released: true };
};
