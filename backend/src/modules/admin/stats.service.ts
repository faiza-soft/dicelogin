import prisma from "../../database/prisma.js";
import { liftExpiredBlocks } from "../../shared/utils/suspension.js";

// Admin → Dashboard: counts and the signups of the last 30 days.

const DAY = 24 * 60 * 60 * 1000;

export const adminStats = async () => {
  await liftExpiredBlocks();
  const now = Date.now();
  const d7 = new Date(now - 7 * DAY);
  const d30 = new Date(now - 30 * DAY);
  const [users, verified, blocked, new7, new30, active7, profiles, teams, staff, signups] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isVerified: true } }),
    prisma.user.count({ where: { suspendedAt: { not: null } } }),
    prisma.user.count({ where: { isVerified: true, createdAt: { gte: d7 } } }),
    prisma.user.count({ where: { isVerified: true, createdAt: { gte: d30 } } }),
    prisma.device.findMany({ where: { lastSeenAt: { gte: d7 }, revokedAt: null }, distinct: ["userId"], select: { userId: true } }),
    prisma.profile.count({ where: { deletedAt: null } }),
    prisma.teamMember.findMany({ where: { status: "active" }, distinct: ["ownerId"], select: { ownerId: true } }),
    prisma.user.count({ where: { role: { not: "USER" } } }),
    prisma.$queryRaw<{ day: Date; count: bigint }[]>`
      SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::bigint AS count
      FROM "User" WHERE "isVerified" = true AND "createdAt" >= ${d30}
      GROUP BY 1 ORDER BY 1`,
  ]);

  // every day of the last 30, zeros included
  const byDay = new Map(signups.map((s) => [s.day.toISOString().slice(0, 10), Number(s.count)]));
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(now - (29 - i) * DAY).toISOString().slice(0, 10);
    return { day: d, signups: byDay.get(d) ?? 0 };
  });

  return {
    users: { total: users, verified, blocked, new7, new30, active7: active7.length },
    profiles,
    teams: teams.length,
    staff,
    signups: days,
  };
};
