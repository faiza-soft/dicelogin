import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";

// Kept apart from transfer.service so profile/lock code can use it without an import cycle.

export const ACTIVE = ["pending", "moving"];

/** Still waiting, or moving right now (a move runs past the offer's end) */
export const openNow = () => [{ status: "moving" }, { status: "pending", expiresAt: { gt: new Date() } }];

/** Profiles waiting to move (or moving) — they can't be opened, deleted or sent again */
export const assertNotInTransfer = async (profileIds: string[]) => {
  if (!profileIds.length) return;
  const t = await prisma.profileTransfer.findFirst({
    where: { profileIds: { hasSome: profileIds }, OR: openNow() },
    select: { toEmail: true, status: true },
  });
  if (t) {
    throw new AppError(
      t.status === "moving" ? "This profile is moving to another account right now." : `This profile is waiting to move to ${t.toEmail}. Cancel the transfer first.`,
      409,
      "PROFILE_IN_TRANSFER",
    );
  }
};
