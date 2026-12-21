import bcrypt from "bcrypt";
import { attachReferrer } from "../billing/referral.service.js";
import crypto from "crypto";
import AppError from "../../shared/errors/AppError.js";
import { generateOTP } from "../../shared/utils/otp.js";
import { sendAccountExistsEmail, sendEmail } from "../../shared/utils/sendEmail.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  signTwoFactorTicket,
  verifyTwoFactorTicket,
} from "../../shared/utils/jwt.js";
import prisma from "../../database/prisma.js";
import { checkSecondFactor } from "../account/twoFactor.service.js";
import { recordLogin, securityAlert } from "../account/security.service.js";
import { isBlocked } from "../../shared/utils/suspension.js";

// Phase 0 schema (migration 20261129000000): OTP ও refresh token hash করে রাখা হয়,
// refresh token family + মেয়াদ + reuse detection, ভুল OTP-তে attempt গোনা ও lock।

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_LOCK_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // jwt.ts-এর "30d"-এর সাথে মিল

const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// ─── Signed-in devices ───────────────────────────────────────
// প্রতিটা login = একটা Device (PC-র নাম / browser, IP, শেষ কবে)। Token-এ deviceId থাকে —
// Device বাতিল হলে সেই login সাথে সাথে বন্ধ (isAuth প্রতিটা request-এ দেখে)।

import type { ClientInfo } from "../../shared/utils/clientInfo.js";
export type { ClientInfo };

const createDevice = async (userId: string, info: ClientInfo) => {
  const name = info.name.slice(0, 80) || "Unknown device";
  // Desktop app একটা PC-তে একটাই login রাখে — একই PC আবার login করলে আগেরটা বন্ধ,
  // নইলে list-এ একই PC বারবার জমে। (Browser-এ নয়: "Chrome on Windows" অনেকগুলো আলাদা হতে পারে)
  if (info.client === "desktop") {
    const old = await prisma.device.findMany({
      where: { userId, client: "desktop", name, revokedAt: null },
      select: { id: true },
    });
    if (old.length) {
      const now = new Date();
      const ids = old.map((d) => d.id);
      await prisma.$transaction([
        prisma.device.updateMany({ where: { id: { in: ids } }, data: { revokedAt: now } }),
        prisma.refreshToken.updateMany({ where: { deviceId: { in: ids }, revokedAt: null }, data: { revokedAt: now } }),
      ]);
    }
  }
  return prisma.device.create({
    data: { userId, name, client: info.client, lastIp: info.ip?.slice(0, 64) ?? null },
  });
};

/** Token-এর device এখনো চালু? (পুরনো token-এ deviceId নেই — সেগুলো চলে) */
export const assertDeviceActive = async (userId: string, deviceId: string | undefined) => {
  if (!deviceId) return;
  const device = await prisma.device.findFirst({ where: { id: deviceId, userId }, select: { revokedAt: true } });
  if (!device || device.revokedAt) throw new AppError("You were signed out on this device.", 401, "DEVICE_SIGNED_OUT");
};

/** নতুন access + refresh token তৈরি; refresh-এর শুধু hash DB-তে যায় */
const issueTokens = async (
  user: { id: string; role: string },
  familyId: string = crypto.randomUUID(),
  deviceId?: string | null,
) => {
  const payload = { id: user.id, role: user.role, ...(deviceId ? { deviceId } : {}) };
  const accessToken = signAccessToken(payload);
  // jti — একই সেকেন্ডে দুটো token-এর hash যেন আলাদা হয়
  const refreshToken = signRefreshToken({ ...payload, jti: crypto.randomUUID() } as typeof payload);

  await prisma.refreshToken.create({
    data: {
      tokenHash: sha256(refreshToken),
      familyId,
      userId: user.id,
      deviceId: deviceId ?? null,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });

  return { accessToken, refreshToken };
};

/** Suspended by DiceLogin staff — no sign-in, no refresh */
const assertNotSuspended = async (user: { id: string; suspendedAt: Date | null; suspendedUntil?: Date | null }) => {
  if (await isBlocked(user)) {
    throw new AppError("This account is blocked. Contact support@dicelogin.com.", 403, "ACCOUNT_SUSPENDED");
  }
};

/**
 * The account with this email, capitals or not (Joy@ = joy@); everything else must be the same. Where two
 * accounts from before differ only in capitals: a verified one first, then the one written exactly like this.
 * (Not Prisma's insensitive mode: there "_" and "%" match any letter.)
 */
const findByEmail = async (email: string) => {
  const [row] = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "User" WHERE lower("email") = lower(${email.trim()})
    ORDER BY "isVerified" DESC, ("email" = ${email.trim()}) DESC, "createdAt" ASC LIMIT 1`;
  return row ? prisma.user.findUnique({ where: { id: row.id } }) : null;
};

// 🟢 SEND OTP
export const sendOtpService = async (email: string) => {
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError("Valid email is required", 400, "INVALID_EMAIL");
  }

  const existing = await findByEmail(email);
  // An account already lives here: never a sign-up code (it would set a new password and sign in
  // without two-step). The owner gets a "you already have an account" email; the answer is the same.
  if (existing?.isVerified) {
    await sendAccountExistsEmail(existing.email);
    return;
  }
  if (existing?.otpLockedUntil && existing.otpLockedUntil > new Date()) {
    throw new AppError("Too many wrong codes. Try again later.", 429, "OTP_LOCKED");
  }

  const otp = generateOTP();
  // otpAttempts is NOT reset: wrong codes count across new codes until one is right or the lock starts
  const otpFields = {
    otp: sha256(otp),
    otpPurpose: "signup",
    otpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
    otpLockedUntil: null,
  };

  // new accounts are kept in small letters
  const address = existing?.email ?? email.toLowerCase();
  await prisma.user.upsert({
    where: { email: address },
    update: otpFields,
    create: { email: address, password: "", ...otpFields },
  });

  await sendEmail(address, otp);
};

type OtpPurpose = "signup" | "reset";

/** OTP যাচাই (signup ও reset একই নিয়মে): মেয়াদ, ৫ বার ভুল → ১৫ মিনিট lock। সফল হলে user ফেরত। */
const consumeOtp = async (email: string, otp: string, purpose: OtpPurpose) => {
  if (typeof email !== "string" || typeof otp !== "string" || !/^\d{6}$/.test(otp)) {
    throw new AppError("Invalid code", 400, "INVALID_OTP");
  }
  const user = await findByEmail(email);
  if (!user || !user.otp || !user.otpExpiresAt || user.otpPurpose !== purpose || (purpose === "signup" && user.isVerified)) {
    throw new AppError("Invalid code", 400, "INVALID_OTP");
  }
  if (user.otpLockedUntil && user.otpLockedUntil > new Date()) {
    throw new AppError("Too many wrong codes. Try again later.", 429, "OTP_LOCKED");
  }
  if (user.otpExpiresAt < new Date()) {
    throw new AppError("The code has expired. Request a new one.", 400, "OTP_EXPIRED");
  }
  if (!safeEqual(user.otp, sha256(otp))) {
    const attempts = user.otpAttempts + 1;
    const locked = attempts >= OTP_MAX_ATTEMPTS;
    await prisma.user.update({
      where: { id: user.id },
      data: locked
        ? { otpAttempts: 0, otp: null, otpExpiresAt: null, otpLockedUntil: new Date(Date.now() + OTP_LOCK_MS) }
        : { otpAttempts: attempts },
    });
    throw new AppError(
      locked ? "Too many wrong codes. Request a new code later." : "Invalid code",
      locked ? 429 : 400,
      locked ? "OTP_LOCKED" : "INVALID_OTP",
    );
  }
  return user;
};

const assertPassword = (password: unknown) => {
  if (typeof password !== "string" || password.length < 6) {
    throw new AppError("Password must be at least 6 characters", 400, "WEAK_PASSWORD");
  }
};

const OTP_CLEARED = { otp: null, otpPurpose: null, otpExpiresAt: null, otpAttempts: 0, otpLockedUntil: null };

// 🟢 VERIFY + SIGNUP
export const verifySignupService = async (email: string, otp: string, password: string, info: ClientInfo, ref?: string) => {
  assertPassword(password);
  const user = await consumeOtp(email, otp, "signup");
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(password, 10), isVerified: true, ...OTP_CLEARED },
  });
  // came with someone's referral link: remember who (a bad or old code is simply ignored)
  await attachReferrer(updated.id, typeof ref === "string" ? ref : undefined).catch((err) => console.error("Referral not saved:", err));
  const device = await createDevice(updated.id, info);
  await recordLogin({ userId: updated.id, email: updated.email, result: "ok", info });
  return issueTokens(updated, undefined, device.id);
};

// 🔑 FORGOT PASSWORD — account না থাকলেও একই উত্তর (কোন email-এ account আছে ফাঁস হয় না)
export const forgotPasswordService = async (email: string) => {
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError("Valid email is required", 400, "INVALID_EMAIL");
  }
  const user = await findByEmail(email);
  if (!user || !user.isVerified) return;
  if (user.otpLockedUntil && user.otpLockedUntil > new Date()) return;

  const otp = generateOTP();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      otp: sha256(otp),
      otpPurpose: "reset",
      otpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
      otpLockedUntil: null,
    },
  });
  // to the address the account has, not the one typed
  await sendEmail(user.email, otp, "reset");
};

// 🔑 RESET PASSWORD — নতুন password; সব device-এর session বাতিল
export const resetPasswordService = async (email: string, otp: string, password: string) => {
  assertPassword(password);
  const user = await consumeOtp(email, otp, "reset");
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { password: await bcrypt.hash(password, 10), ...OTP_CLEARED },
    }),
    prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.device.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  securityAlert(user.id, "password_changed", { How: "Password reset with an email code" });
};

// 🔐 LOGIN
export const loginService = async (email: string, password: string, info: ClientInfo) => {
  if (typeof email !== "string" || typeof password !== "string") {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  const user = await findByEmail(email);

  // একই message — কোন email-এর account আছে তা ফাঁস না করার জন্য
  if (!user || !user.isVerified || !user.password || !(await bcrypt.compare(password, user.password))) {
    await recordLogin({ userId: user?.id ?? null, email, result: "wrong_password", info });
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }
  if (await isBlocked(user)) await recordLogin({ userId: user.id, email, result: "blocked", info });
  await assertNotSuspended(user);

  // Two-step sign-in on: no session yet — a short ticket for /auth/login/2fa
  if (user.twoFactorEnabledAt) {
    return { twoFactorTicket: signTwoFactorTicket({ id: user.id, dn: info.name.slice(0, 80), cl: info.client }) };
  }

  const device = await createDevice(user.id, info);
  await recordLogin({ userId: user.id, email, result: "ok", info });
  return issueTokens(user, undefined, device.id);
};

// 🔐 LOGIN — step 2: authenticator or backup code
export const loginTwoFactorService = async (ticket: unknown, code: unknown, ip?: string | null) => {
  let t;
  try {
    if (typeof ticket !== "string") throw new Error();
    t = verifyTwoFactorTicket(ticket);
  } catch {
    throw new AppError("This sign-in has expired. Please log in again.", 401, "2FA_TICKET_EXPIRED");
  }
  const user = await prisma.user.findUnique({ where: { id: t.id } });
  if (!user || !user.twoFactorEnabledAt) {
    throw new AppError("This sign-in has expired. Please log in again.", 401, "2FA_TICKET_EXPIRED");
  }
  await assertNotSuspended(user);
  const info = { name: t.dn, client: t.cl, ip };
  let result;
  try {
    result = await checkSecondFactor(user, code);
  } catch (err) {
    await recordLogin({ userId: user.id, email: user.email, result: "2fa_failed", twoFactor: true, info });
    throw err;
  }
  const device = await createDevice(user.id, info);
  await recordLogin({ userId: user.id, email: user.email, result: "ok", twoFactor: true, info });
  const tokens = await issueTokens(user, undefined, device.id);
  return { tokens, backupCodesLeft: result.method === "backup" ? result.remaining : undefined };
};

// 🔄 REFRESH (rotation + reuse detection)
export const refreshService = async (oldToken: string, ip?: string | null) => {
  try {
    verifyRefreshToken(oldToken);
  } catch {
    throw new AppError("Invalid refresh token", 401, "INVALID_REFRESH");
  }

  const tokenDoc = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(oldToken) } });
  if (!tokenDoc) {
    throw new AppError("Refresh token not found", 401, "INVALID_REFRESH");
  }

  // আগে ব্যবহার হয়ে যাওয়া token আবার এলে — চুরি হয়ে থাকতে পারে: পুরো family বাতিল
  if (tokenDoc.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { familyId: tokenDoc.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new AppError("Session expired. Please log in again.", 401, "REFRESH_REUSED");
  }
  if (tokenDoc.expiresAt < new Date()) {
    throw new AppError("Session expired. Please log in again.", 401, "REFRESH_EXPIRED");
  }

  const user = await prisma.user.findUnique({ where: { id: tokenDoc.userId }, select: { id: true, role: true, suspendedAt: true, suspendedUntil: true } });
  if (!user) throw new AppError("User not found", 401, "INVALID_REFRESH");
  await assertNotSuspended(user);

  // অন্য device থেকে sign out করানো হয়েছে
  if (tokenDoc.deviceId) {
    const device = await prisma.device.findUnique({ where: { id: tokenDoc.deviceId }, select: { revokedAt: true } });
    if (!device || device.revokedAt) throw new AppError("You were signed out on this device.", 401, "DEVICE_SIGNED_OUT");
    await prisma.device.update({
      where: { id: tokenDoc.deviceId },
      data: { lastSeenAt: new Date(), ...(ip ? { lastIp: ip.slice(0, 64) } : {}) },
    });
  }

  await prisma.refreshToken.update({ where: { id: tokenDoc.id }, data: { revokedAt: new Date() } });

  // role DB থেকে নেওয়া — পুরনো token-এর role কপি হয় না
  const { accessToken, refreshToken } = await issueTokens(user, tokenDoc.familyId, tokenDoc.deviceId);
  return { access: accessToken, refresh: refreshToken };
};

export const meService = async (accessToken: string) => {
  if (!accessToken) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");

  let decoded;
  try {
    decoded = verifyAccessToken(accessToken);
  } catch {
    throw new AppError("Invalid token", 401, "UNAUTHORIZED");
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.id },
    select: { id: true, email: true, role: true, createdAt: true, twoFactorEnabledAt: true },
  });

  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  await assertDeviceActive(user.id, decoded.deviceId);

  const { twoFactorEnabledAt, ...rest } = user;
  return { ...rest, twoFactorEnabled: !!twoFactorEnabledAt };
};

// 🚪 LOGOUT
export const logoutService = async (token: string | undefined) => {
  // token না থাকলে কিছুই করবে না (undefined filter দিলে Prisma সব row ধরত)
  if (typeof token !== "string" || !token) return;
  const doc = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) }, select: { deviceId: true } });
  await prisma.refreshToken.updateMany({
    where: { tokenHash: sha256(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (doc?.deviceId) await signOutDevices(undefined, [doc.deviceId]);
};

// ─── Device list (Settings) ──────────────────────────────────

/** Device বাতিল + তার সব refresh token */
const signOutDevices = async (userId: string | undefined, ids: string[]) => {
  if (!ids.length) return 0;
  const now = new Date();
  const where = { id: { in: ids }, revokedAt: null, ...(userId ? { userId } : {}) };
  const devices = await prisma.device.findMany({ where, select: { id: true } });
  const deviceIds = devices.map((d) => d.id);
  if (!deviceIds.length) return 0;
  await prisma.$transaction([
    prisma.device.updateMany({ where: { id: { in: deviceIds } }, data: { revokedAt: now } }),
    prisma.refreshToken.updateMany({ where: { deviceId: { in: deviceIds }, revokedAt: null }, data: { revokedAt: now } }),
  ]);
  return deviceIds.length;
};

/** চালু login-গুলো (৩০ দিনের মধ্যে ব্যবহার হয়েছে, বাতিল নয়) */
export const listDevicesService = async (userId: string, currentDeviceId?: string) => {
  const since = new Date(Date.now() - REFRESH_TTL_MS);
  const rows = await prisma.device.findMany({
    where: { userId, revokedAt: null, lastSeenAt: { gte: since } },
    select: { id: true, name: true, client: true, lastSeenAt: true, lastIp: true, createdAt: true },
    orderBy: { lastSeenAt: "desc" },
    take: 100,
  });
  return rows.map((d) => ({ ...d, current: d.id === currentDeviceId }));
};

export const signOutDeviceService = async (userId: string, id: string) => {
  const count = await signOutDevices(userId, [id]);
  if (!count) throw new AppError("Device not found", 404, "DEVICE_NOT_FOUND");
  return { signedOut: count };
};

export const signOutOtherDevicesService = async (userId: string, currentDeviceId?: string) => {
  const others = await prisma.device.findMany({
    where: { userId, revokedAt: null, ...(currentDeviceId ? { id: { not: currentDeviceId } } : {}) },
    select: { id: true },
  });
  const signedOut = await signOutDevices(userId, others.map((d) => d.id));
  // Device list-এর আগের login (token-এ device নেই) — সেগুলোও বন্ধ
  const legacy = await prisma.refreshToken.updateMany({
    where: { userId, deviceId: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { signedOut: signedOut + (legacy.count ? 1 : 0) };
};
