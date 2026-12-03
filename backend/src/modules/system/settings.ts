import { Prisma } from "@prisma/client";
import { Request, Response, NextFunction } from "express";
import prisma from "../../database/prisma.js";

// System settings (key → JSON) with a short in-memory cache, so reading them on every request is cheap.

export type Maintenance = { enabled: boolean; message: string };
/** Launch offer: until this moment (ISO) every workspace gets every feature, unlimited and free; null = off */
export type LaunchPromo = { until: string | null };
export type SettingValues = {
  maintenance: Maintenance;
  /** desktop apps older than this must update before they can be used */
  minimumDesktopVersion: string;
  launchPromo: LaunchPromo;
};

const DEFAULTS: SettingValues = {
  maintenance: { enabled: false, message: "" },
  minimumDesktopVersion: "0.0.0",
  launchPromo: { until: null },
};

const TTL_MS = 10_000;
const cache = new Map<string, { value: unknown; at: number }>();

export const getSetting = async <K extends keyof SettingValues>(key: K): Promise<SettingValues[K]> => {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as SettingValues[K];
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  const value = (row?.value as SettingValues[K] | undefined) ?? DEFAULTS[key];
  cache.set(key, { value, at: Date.now() });
  return value;
};

export const setSetting = async <K extends keyof SettingValues>(key: K, value: SettingValues[K], by: string) => {
  await prisma.systemSetting.upsert({
    where: { key },
    create: { key, value: value as Prisma.InputJsonValue, updatedBy: by },
    update: { value: value as Prisma.InputJsonValue, updatedBy: by },
  });
  cache.set(key, { value, at: Date.now() });
};

/** The launch offer's end, if it's running now */
export const activePromoUntil = async (now = new Date()) => {
  const { until } = await getSetting("launchPromo");
  if (!until) return null;
  const end = new Date(until);
  return Number.isFinite(end.getTime()) && end > now ? end : null;
};

/** Clear the cache (tests) */
export const clearSettingsCache = () => cache.clear();

/**
 * Maintenance mode: customer features answer 503. Sign-in, account, public pages and the admin
 * area keep working, so staff can turn it off again.
 */
export const maintenanceGate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const m = await getSetting("maintenance");
    if (!m.enabled) return next();
    res.status(503).json({
      success: false,
      message: m.message || "DiceLogin is down for maintenance. Please try again soon.",
      error: { code: "MAINTENANCE" },
    });
  } catch (err) {
    next(err);
  }
};

/** "0.10.2" > "0.9.9" */
export const compareVersions = (a: string, b: string) => {
  const pa = a.split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = b.split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
};
