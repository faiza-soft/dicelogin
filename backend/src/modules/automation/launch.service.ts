import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { emitEvent } from "./webhook.service.js";

// Launch log — the desktop app reports every open, close and failed open (from the app, the Local API,
// the cloud API or a remote command). Profile → Activity, webhooks, and the admin's top launch errors.

export const SOURCES = ["app", "local-api", "cloud-api", "remote", "schedule"] as const;
export const RESULTS = ["opened", "closed", "failed", "ip_changed"] as const;

export type LaunchInput = {
  source: (typeof SOURCES)[number];
  result: (typeof RESULTS)[number];
  error?: string | null;
  durationMs?: number | null;
  headless?: boolean;
  deviceName?: string;
  /** proxy.ip_changed */
  fromIp?: string;
  toIp?: string;
};

const KEEP_DAYS = 180;

export const recordLaunchEvent = async (ownerId: string, userEmail: string, profileId: string, input: LaunchInput) => {
  const profile = await prisma.profile.findFirst({ where: { id: profileId, userId: ownerId }, select: { id: true, name: true } });
  if (!profile) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
  const error =
    input.result === "ip_changed"
      ? `IP changed from ${input.fromIp ?? "?"} to ${input.toIp ?? "?"}`
      : (input.error?.slice(0, 2000) ?? null);
  const row = await prisma.launchEvent.create({
    data: {
      ownerId,
      profileId,
      profileName: profile.name.slice(0, 120),
      userEmail,
      deviceName: input.deviceName?.slice(0, 80) ?? "",
      source: input.source,
      result: input.result,
      error,
      durationMs: input.durationMs ?? null,
      headless: !!input.headless,
    },
  });

  const data = { profileId, profileName: profile.name, source: input.source, device: row.deviceName, by: userEmail, headless: row.headless };
  if (input.result === "opened") emitEvent(ownerId, "profile.opened", data);
  else if (input.result === "closed") emitEvent(ownerId, "profile.closed", { ...data, durationMs: row.durationMs });
  else if (input.result === "failed") emitEvent(ownerId, "launch.failed", { ...data, error });
  else emitEvent(ownerId, "proxy.ip_changed", { ...data, fromIp: input.fromIp ?? null, toIp: input.toIp ?? null });

  if (Math.random() < 0.01) {
    await prisma.launchEvent.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 86400_000) } } });
  }
  return row;
};

export const profileActivity = (ownerId: string, profileId: string) =>
  prisma.launchEvent.findMany({
    where: { ownerId, profileId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, source: true, result: true, error: true, durationMs: true, headless: true, deviceName: true, userEmail: true, createdAt: true },
  });

/** Staff: the most common launch errors of the last 7 days (all customers) */
export const topLaunchErrors = async () => {
  const since = new Date(Date.now() - 7 * 86400_000);
  const rows = await prisma.launchEvent.groupBy({
    by: ["error"],
    where: { result: "failed", createdAt: { gte: since } },
    _count: { _all: true },
    orderBy: { _count: { error: "desc" } },
    take: 10,
  });
  return rows.map((r) => ({ error: r.error ?? "unknown", count: r._count._all }));
};
