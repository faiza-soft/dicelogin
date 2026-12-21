import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import type { Workspace } from "../../middlewares/workspace.js";
import { createProfile } from "./profile.service.js";

// Quick profiles — opened with one click, gone for good when the browser closes (never in the trash,
// never in the cloud). They count towards the plan's limit while they exist.

export type QuickInput = { browserType: "chromium" | "firefox"; os: "windows" | "mac" | "linux"; savedProxyId?: string | null; url?: string | null };

export const createQuickProfile = (ws: Workspace, deviceId: string, input: QuickInput) => {
  // a manager works only in their own groups, so it goes into one of them
  const groupId = ws.groupIds === null ? null : ws.groupIds[0];
  if (groupId === undefined) throw new AppError("You don't have access to any group yet.", 403, "GROUP_NOT_ALLOWED");
  return createProfile(
    ws.ownerId,
    {
      name: "Quick profile",
      groupId,
      os: { type: input.os },
      browser: { type: input.browserType },
      proxy: input.savedProxyId ? { setting: "saved", type: "http", savedProxyId: input.savedProxyId } : null,
      tabs: input.url ? [input.url] : [],
      clearOnClose: "all",
      cloudSync: false,
      fingerprint: { webrtc: "protect", timezone: "proxy", location: "proxy", language: "proxy" },
    },
    { quickDeviceId: deviceId },
  );
};

/** Delete this computer's quick profiles: the ones in `ids`, or all but the ones still open (`keep`) */
export const discardQuickProfiles = async (ownerId: string, deviceId: string, which: { ids: string[] } | { keep: string[] }) => {
  const { count } = await prisma.profile.deleteMany({
    where: { userId: ownerId, quickDeviceId: deviceId, id: "ids" in which ? { in: which.ids } : { notIn: which.keep } },
  });
  return { deleted: count };
};

const LEFT_BEHIND_MS = 24 * 60 * 60 * 1000;

/** Quick profiles whose computer never came back to delete them */
export const sweepQuickProfiles = async (now = new Date()) => {
  const { count } = await prisma.profile.deleteMany({
    where: {
      quickDeviceId: { not: null },
      createdAt: { lt: new Date(now.getTime() - LEFT_BEHIND_MS) },
      OR: [{ lock: null }, { lock: { heartbeatAt: { lt: new Date(now.getTime() - LEFT_BEHIND_MS) } } }],
    },
  });
  return count;
};

export const startQuickSweeper = () => {
  setInterval(() => void sweepQuickProfiles().catch((err) => console.error("quick profiles:", (err as Error).message)), 60 * 60 * 1000).unref();
};
