import bcrypt from "bcrypt";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { storage } from "../../shared/storage/storage.js";
import { sendSecurityEmail } from "../../shared/utils/sendEmail.js";
import { checkSecondFactor } from "./twoFactor.service.js";

// Deleting an account — by the customer (Account → Security) or by staff (Admin → Users).

/** What goes with the account, shown before the customer confirms */
export const deletionSummary = async (userId: string) => {
  const now = new Date();
  const [profiles, members, otherTeams, subscription, twoFactor] = await Promise.all([
    prisma.profile.count({ where: { userId, deletedAt: null } }),
    prisma.teamMember.count({ where: { ownerId: userId, status: { in: ["active", "pending"] } } }),
    prisma.teamMember.count({ where: { userId, status: "active" } }),
    prisma.subscription.findUnique({ where: { userId }, select: { status: true, currentPeriodEnd: true, plan: { select: { name: true } } } }),
    prisma.user.findUnique({ where: { id: userId }, select: { twoFactorEnabledAt: true } }),
  ]);
  const paidPlan = subscription && subscription.status === "active" && subscription.currentPeriodEnd > now ? subscription : null;
  return {
    profiles,
    members,
    otherTeams,
    plan: paidPlan ? { name: paidPlan.plan.name, until: paidPlan.currentPeriodEnd } : null,
    twoFactor: !!twoFactor?.twoFactorEnabledAt,
  };
};

/**
 * Delete an account and everything in its workspace: profiles, proxies, groups, team, keys, automations,
 * cloud backups (the files too). Paid and refunded invoices stay for the books, with the billed email;
 * open ones go. Membership in other teams ends; those teams keep their data.
 */
export const deleteCustomer = async (id: string) => {
  const own = { ownerId: id };
  const files = await prisma.profileSnapshot.findMany({ where: own, select: { storageKey: true } });
  await prisma.$transaction([
    prisma.invoice.deleteMany({ where: { userId: id, status: { notIn: ["paid", "refunded"] } } }),
    prisma.profileSession.deleteMany({ where: own }),
    prisma.profileRevision.deleteMany({ where: own }),
    prisma.profileSnapshot.deleteMany({ where: own }),
    prisma.profileTransfer.updateMany({
      where: { OR: [{ fromUserId: id }, { toUserId: id }], status: "pending" },
      data: { status: "cancelled", finishedAt: new Date() },
    }),
    prisma.profileTemplate.deleteMany({ where: own }),
    prisma.workspaceKey.deleteMany({ where: own }),
    prisma.apiKey.deleteMany({ where: own }),
    prisma.launchEvent.deleteMany({ where: own }),
    prisma.webhook.deleteMany({ where: own }),
    prisma.task.deleteMany({ where: own }),
    prisma.run.deleteMany({ where: own }),
    prisma.schedule.deleteMany({ where: own }),
    prisma.flow.deleteMany({ where: own }),
    // the account's own credit goes with it (rewards it gave someone else stay in their history)
    prisma.creditEntry.deleteMany({ where: { userId: id } }),
    prisma.loginEvent.deleteMany({ where: { userId: id } }),
    prisma.clientError.deleteMany({ where: { userId: id } }),
    prisma.user.delete({ where: { id } }),
  ]);
  // the backup files, once no row points at them (a copy can share a file with another account's backup)
  for (const key of new Set(files.map((f) => f.storageKey))) {
    if (await prisma.profileSnapshot.count({ where: { storageKey: key } })) continue;
    await storage()
      .remove(key)
      .catch((err) => console.error("Backup file delete failed:", (err as Error).message));
  }
};

/** The customer deletes their own account: password, the two-step code if it's on, and their email typed out */
export const deleteOwnAccount = async (userId: string, input: { password: string; code?: string; confirm: string }) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, role: true, password: true, twoFactorSecret: true, twoFactorEnabledAt: true, twoFactorLastStep: true, twoFactorBackupCodes: true },
  });
  if (!user) throw new AppError("Account not found", 404, "USER_NOT_FOUND");
  if (user.role !== "USER") throw new AppError("A DiceLogin staff account can't be deleted here. Ask a super admin.", 403, "STAFF_ACCOUNT");
  if (!user.password || !(await bcrypt.compare(input.password, user.password))) {
    throw new AppError("Your password isn't right.", 400, "WRONG_PASSWORD");
  }
  if (user.twoFactorEnabledAt) await checkSecondFactor(user, input.code);
  if (input.confirm.trim().toLowerCase() !== user.email.toLowerCase()) {
    throw new AppError("Type your account's email to confirm.", 400, "CONFIRM_MISMATCH");
  }
  await deleteCustomer(user.id);
  if (process.env.EMAIL_USER) {
    sendSecurityEmail(
      user.email,
      "Your DiceLogin account was deleted",
      "Account deleted",
      "Your DiceLogin account and its profiles, proxies, team and backups were deleted. If you didn't do this, reply to this email right away.",
      [`Time: ${new Date().toUTCString()}`],
    ).catch((err) => console.error("account deleted email failed:", (err as Error).message));
  }
  return { email: user.email };
};
