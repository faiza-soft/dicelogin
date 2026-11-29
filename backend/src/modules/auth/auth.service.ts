import bcrypt from "bcrypt";
import crypto from "crypto";
import AppError from "../../shared/errors/AppError.js";
import { generateOTP } from "../../shared/utils/otp.js";
import { sendEmail } from "../../shared/utils/sendEmail.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from "../../shared/utils/jwt.js";
import prisma from "../../database/prisma.js";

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

/** নতুন access + refresh token তৈরি; refresh-এর শুধু hash DB-তে যায় */
const issueTokens = async (user: { id: string; role: string }, familyId: string = crypto.randomUUID()) => {
  const payload = { id: user.id, role: user.role };
  const accessToken = signAccessToken(payload);
  // jti — একই সেকেন্ডে দুটো token-এর hash যেন আলাদা হয়
  const refreshToken = signRefreshToken({ ...payload, jti: crypto.randomUUID() } as typeof payload);

  await prisma.refreshToken.create({
    data: {
      tokenHash: sha256(refreshToken),
      familyId,
      userId: user.id,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });

  return { accessToken, refreshToken };
};

// 🟢 SEND OTP
export const sendOtpService = async (email: string) => {
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError("Valid email is required", 400, "INVALID_EMAIL");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing?.otpLockedUntil && existing.otpLockedUntil > new Date()) {
    throw new AppError("Too many wrong codes. Try again later.", 429, "OTP_LOCKED");
  }

  const otp = generateOTP();
  const otpFields = {
    otp: sha256(otp),
    otpPurpose: "signup",
    otpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
    otpAttempts: 0,
    otpLockedUntil: null,
  };

  await prisma.user.upsert({
    where: { email },
    update: otpFields,
    create: { email, password: "", ...otpFields },
  });

  await sendEmail(email, otp);
};

type OtpPurpose = "signup" | "reset";

/** OTP যাচাই (signup ও reset একই নিয়মে): মেয়াদ, ৫ বার ভুল → ১৫ মিনিট lock। সফল হলে user ফেরত। */
const consumeOtp = async (email: string, otp: string, purpose: OtpPurpose) => {
  if (typeof email !== "string" || typeof otp !== "string" || !/^\d{6}$/.test(otp)) {
    throw new AppError("Invalid code", 400, "INVALID_OTP");
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.otp || !user.otpExpiresAt || user.otpPurpose !== purpose) {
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
export const verifySignupService = async (email: string, otp: string, password: string) => {
  assertPassword(password);
  const user = await consumeOtp(email, otp, "signup");
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(password, 10), isVerified: true, ...OTP_CLEARED },
  });
  return issueTokens(updated);
};

// 🔑 FORGOT PASSWORD — account না থাকলেও একই উত্তর (কোন email-এ account আছে ফাঁস হয় না)
export const forgotPasswordService = async (email: string) => {
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError("Valid email is required", 400, "INVALID_EMAIL");
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isVerified) return;
  if (user.otpLockedUntil && user.otpLockedUntil > new Date()) return;

  const otp = generateOTP();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      otp: sha256(otp),
      otpPurpose: "reset",
      otpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
      otpAttempts: 0,
      otpLockedUntil: null,
    },
  });
  await sendEmail(email, otp, "reset");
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
  ]);
};

// 🔐 LOGIN
export const loginService = async (email: string, password: string) => {
  if (typeof email !== "string" || typeof password !== "string") {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  const user = await prisma.user.findUnique({ where: { email } });

  // একই message — কোন email-এর account আছে তা ফাঁস না করার জন্য
  if (!user || !user.isVerified || !user.password || !(await bcrypt.compare(password, user.password))) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  return issueTokens(user);
};

// 🔄 REFRESH (rotation + reuse detection)
export const refreshService = async (oldToken: string) => {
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

  const user = await prisma.user.findUnique({ where: { id: tokenDoc.userId }, select: { id: true, role: true } });
  if (!user) throw new AppError("User not found", 401, "INVALID_REFRESH");

  await prisma.refreshToken.update({ where: { id: tokenDoc.id }, data: { revokedAt: new Date() } });

  // role DB থেকে নেওয়া — পুরনো token-এর role কপি হয় না
  const { accessToken, refreshToken } = await issueTokens(user, tokenDoc.familyId);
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
    select: { id: true, email: true, role: true },
  });

  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");

  return user;
};

// 🚪 LOGOUT
export const logoutService = async (token: string | undefined) => {
  // token না থাকলে কিছুই করবে না (undefined filter দিলে Prisma সব row ধরত)
  if (typeof token !== "string" || !token) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: sha256(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
};
