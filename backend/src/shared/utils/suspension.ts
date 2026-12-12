import prisma from "../../database/prisma.js";

// Blocked (suspended) by DiceLogin staff — for good, or until a set time. A timed block that has run out
// is cleared the first time it's looked at, so every check below sees the account as free again.

const CLEARED = { suspendedAt: null, suspendReason: null, suspendedUntil: null };

/** Clear every timed block that has ended (before counting or listing blocked accounts) */
export const liftExpiredBlocks = () => prisma.user.updateMany({ where: { suspendedUntil: { lte: new Date() } }, data: CLEARED });

/** Is this account blocked right now? Lifts a timed block that has ended. */
export const isBlocked = async (user: { id: string; suspendedAt: Date | null; suspendedUntil?: Date | null }) => {
  if (!user.suspendedAt) return false;
  if (user.suspendedUntil && user.suspendedUntil <= new Date()) {
    await prisma.user.updateMany({ where: { id: user.id, suspendedUntil: { lte: new Date() } }, data: CLEARED });
    return false;
  }
  return true;
};
