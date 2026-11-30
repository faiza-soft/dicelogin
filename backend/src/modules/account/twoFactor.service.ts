import bcrypt from "bcrypt";
import crypto from "crypto";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { decryptSecret, encryptSecret } from "../../shared/utils/secretBox.js";
import {
  generateBackupCodes,
  generateTotpSecret,
  normalizeBackupCode,
  otpauthUrl,
  verifyTotp,
} from "../../shared/utils/totp.js";

// Two-step sign-in. Setup: a pending secret is saved, the user scans it and confirms with a code,
// then it becomes active and 10 backup codes are shown once. Each code works once.

const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");

const hashCodes = (codes: string[]) => codes.map((c) => sha256(normalizeBackupCode(c)));

type TwoFactorUser = {
  id: string;
  twoFactorSecret: string | null;
  twoFactorLastStep: number | null;
  twoFactorBackupCodes: string[];
};

/**
 * Checks an authenticator code or a backup code for a user with 2FA on.
 * A code can't be used twice. Throws INVALID_2FA_CODE.
 */
export const checkSecondFactor = async (user: TwoFactorUser, rawCode: unknown) => {
  const code = typeof rawCode === "string" ? rawCode.trim() : "";
  const secret = decryptSecret(user.twoFactorSecret);
  if (!secret || !code) throw new AppError("Enter the code from your authenticator app.", 400, "INVALID_2FA_CODE");

  const digits = code.replace(/\s/g, "");
  if (/^\d{6}$/.test(digits)) {
    const step = verifyTotp(secret, digits);
    if (step !== null && (user.twoFactorLastStep === null || step > user.twoFactorLastStep)) {
      // only one sign-in per code: the step must move forward
      const updated = await prisma.user.updateMany({
        where: { id: user.id, OR: [{ twoFactorLastStep: null }, { twoFactorLastStep: { lt: step } }] },
        data: { twoFactorLastStep: step },
      });
      if (updated.count) return { method: "app" as const };
    }
    throw new AppError("That code isn't right. Check the time on your phone and try again.", 400, "INVALID_2FA_CODE");
  }

  const hash = sha256(normalizeBackupCode(code));
  if (user.twoFactorBackupCodes.includes(hash)) {
    await prisma.user.update({
      where: { id: user.id },
      data: { twoFactorBackupCodes: user.twoFactorBackupCodes.filter((h) => h !== hash) },
    });
    return { method: "backup" as const, remaining: user.twoFactorBackupCodes.length - 1 };
  }
  throw new AppError("That code isn't right.", 400, "INVALID_2FA_CODE");
};

const loadUser = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      password: true,
      twoFactorSecret: true,
      twoFactorPendingSecret: true,
      twoFactorEnabledAt: true,
      twoFactorLastStep: true,
      twoFactorBackupCodes: true,
    },
  });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  return user;
};

export const twoFactorStatus = async (userId: string) => {
  const user = await loadUser(userId);
  return {
    enabled: !!user.twoFactorEnabledAt,
    enabledAt: user.twoFactorEnabledAt,
    backupCodesLeft: user.twoFactorEnabledAt ? user.twoFactorBackupCodes.length : 0,
  };
};

/** Step 1 — new secret to scan (not active yet) */
export const startTwoFactorSetup = async (userId: string) => {
  const user = await loadUser(userId);
  if (user.twoFactorEnabledAt) throw new AppError("Two-step sign-in is already on.", 409, "2FA_ALREADY_ON");
  const secret = generateTotpSecret();
  await prisma.user.update({ where: { id: userId }, data: { twoFactorPendingSecret: encryptSecret(secret) } });
  return { secret, otpauthUrl: otpauthUrl(secret, user.email) };
};

/** Step 2 — confirm with a code from the app; returns backup codes (shown once) */
export const confirmTwoFactorSetup = async (userId: string, code: unknown) => {
  const user = await loadUser(userId);
  if (user.twoFactorEnabledAt) throw new AppError("Two-step sign-in is already on.", 409, "2FA_ALREADY_ON");
  const secret = decryptSecret(user.twoFactorPendingSecret);
  if (!secret) throw new AppError("Start the setup again.", 400, "2FA_NOT_STARTED");
  const step = typeof code === "string" ? verifyTotp(secret, code.replace(/\s/g, "")) : null;
  if (step === null) throw new AppError("That code isn't right. Check the time on your phone and try again.", 400, "INVALID_2FA_CODE");

  const backupCodes = generateBackupCodes();
  await prisma.user.update({
    where: { id: userId },
    data: {
      twoFactorSecret: encryptSecret(secret),
      twoFactorPendingSecret: null,
      twoFactorEnabledAt: new Date(),
      twoFactorLastStep: step,
      twoFactorBackupCodes: hashCodes(backupCodes),
    },
  });
  return { backupCodes };
};

const assertPassword = async (hash: string, password: unknown) => {
  if (typeof password !== "string" || !hash || !(await bcrypt.compare(password, hash))) {
    throw new AppError("Your password isn't right.", 400, "WRONG_PASSWORD");
  }
};

/** Turn off — needs the password and a current code */
export const disableTwoFactor = async (userId: string, password: unknown, code: unknown, opts?: { staff?: boolean }) => {
  if (opts?.staff) throw new AppError("DiceLogin staff accounts must keep two-step sign-in on.", 403, "2FA_REQUIRED");
  const user = await loadUser(userId);
  if (!user.twoFactorEnabledAt) return;
  await assertPassword(user.password, password);
  await checkSecondFactor(user, code);
  await prisma.user.update({
    where: { id: userId },
    data: {
      twoFactorSecret: null,
      twoFactorPendingSecret: null,
      twoFactorEnabledAt: null,
      twoFactorLastStep: null,
      twoFactorBackupCodes: [],
    },
  });
};

/** New backup codes (old ones stop working) — needs a current code */
export const regenerateBackupCodes = async (userId: string, code: unknown) => {
  const user = await loadUser(userId);
  if (!user.twoFactorEnabledAt) throw new AppError("Two-step sign-in is off.", 400, "2FA_OFF");
  await checkSecondFactor(user, code);
  const backupCodes = generateBackupCodes();
  await prisma.user.update({ where: { id: userId }, data: { twoFactorBackupCodes: hashCodes(backupCodes) } });
  return { backupCodes };
};
