import bcrypt from "bcrypt";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import type { Workspace } from "../../middlewares/workspace.js";
import { effectivePlan } from "../billing/billing.service.js";

// Account — /api/account: overview numbers and password change (2FA is in twoFactor.service).

export const accountOverview = async (userId: string, ws: Workspace) => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [user, profiles, groups, members, proxies, extensions, devices] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, createdAt: true, twoFactorEnabledAt: true },
    }),
    prisma.profile.count({ where: { userId: ws.ownerId, deletedAt: null } }),
    prisma.profileGroup.count({ where: { userId: ws.ownerId } }),
    prisma.teamMember.count({ where: { ownerId: ws.ownerId, status: "active" } }),
    prisma.savedProxy.count({ where: { userId: ws.ownerId } }),
    prisma.extension.count({ where: { ownerId: ws.ownerId } }),
    prisma.device.count({ where: { userId, revokedAt: null, lastSeenAt: { gte: since } } }),
  ]);
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  const { plan, subscription, promoUntil, grant } = await effectivePlan(ws.ownerId);

  // Managers / Members only see numbers for their own groups' profiles
  const visibleProfiles =
    ws.groupIds === null
      ? profiles
      : await prisma.profile.count({ where: { userId: ws.ownerId, deletedAt: null, groupId: { in: ws.groupIds } } });

  return {
    account: { email: user.email, createdAt: user.createdAt, twoFactorEnabled: !!user.twoFactorEnabledAt, devices },
    workspace: {
      ownerId: ws.ownerId,
      ownerEmail: ws.ownerEmail,
      role: ws.role,
      plan: {
        id: plan.id,
        name: plan.name,
        profileLimit: plan.profileLimit,
        memberLimit: plan.memberLimit,
        renewsAt: subscription && subscription.planId === plan.id ? subscription.currentPeriodEnd : null,
        /** the launch offer: free and unlimited until then */
        freeUntil: promoUntil,
        /** extra limits DiceLogin gave the account (null = none); they end then (null = no end) */
        extraUntil: grant ? grant.until : null,
        hasExtra: !!grant,
      },
      totalProfiles: ws.groupIds === null ? profiles : undefined,
      profiles: visibleProfiles,
      ...(ws.groupIds === null ? { groups, members: members + 1, proxies, extensions } : {}),
    },
  };
};

/** Change password; every other device is signed out */
export const changePassword = async (
  userId: string,
  currentPassword: string,
  newPassword: string,
  keepDeviceId?: string,
) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true } });
  if (!user || !user.password || !(await bcrypt.compare(currentPassword, user.password))) {
    throw new AppError("Your current password isn't right.", 400, "WRONG_PASSWORD");
  }
  if (currentPassword === newPassword) {
    throw new AppError("Choose a password you haven't used here.", 400, "SAME_PASSWORD");
  }
  const now = new Date();
  const others = keepDeviceId ? { id: { not: keepDeviceId } } : {};
  const result = await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { password: await bcrypt.hash(newPassword, 10) } }),
    prisma.device.updateMany({ where: { userId, revokedAt: null, ...others }, data: { revokedAt: now } }),
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null, ...(keepDeviceId ? { OR: [{ deviceId: null }, { deviceId: { not: keepDeviceId } }] } : {}) },
      data: { revokedAt: now },
    }),
  ]);
  return { signedOut: result[1].count };
};
