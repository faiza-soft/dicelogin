import type { Request } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";

// সাধারণ API — শুধু অস্বাভাবিক flood আটকানো। আগে ১৫ মিনিটে ১০০ ছিল: dashboard-এ কয়েকটা page
// ঘুরলেই একজন সাধারণ user ছাড়িয়ে যেত ও logout হয়ে যেত (একই office IP-তে team হলে আরো দ্রুত)।
// Sign-in has no separate per-IP limit; wrong codes lock per account (auth.service).
export const globalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 600, // প্রতি IP-তে মিনিটে ৬০০ request
  standardHeaders: true,
  skip: () => process.env.NODE_ENV === "test", // automated test অনেকবার login করে
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

/** Sending a payment (screenshot upload) — a few per hour is plenty */
export const paymentLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  skip: () => process.env.NODE_ENV === "test",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many payment sends. Try again in an hour or contact support.",
  },
});

/** Opening a gateway's payment page (an open one is reused, so this is only against hammering) */
export const gatewayStartLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  skip: () => process.env.NODE_ENV === "test",
  legacyHeaders: false,
  message: { success: false, message: "Too many tries to pay. Try again in an hour or contact support.", error: { code: "RATE_LIMITED" } },
});

// ─── Sign-in and email codes ────────────────────────────────────────────────
// Keys use the email as typed (lower-cased) — the same for an address with or without an account,
// so a 429 never tells whether an account exists. IPs go through ipKeyGenerator (IPv6 /56 blocks).

const emailOf = (req: Request) => String(req.body?.email ?? "").trim().toLowerCase();
const tooMany = (message: string) => ({ success: false, message, error: { code: "RATE_LIMITED" } });

/** Wrong passwords: 10 per email from one address, 50 from one address, per 15 minutes (right ones don't count) */
export const loginLimiter = [
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? "")}|${emailOf(req)}`,
    standardHeaders: true,
    legacyHeaders: false,
    message: tooMany("Too many wrong passwords. Try again in 15 minutes, or reset your password."),
  }),
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 50,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? ""),
    standardHeaders: true,
    legacyHeaders: false,
    message: tooMany("Too many wrong sign-ins from your network. Try again in 15 minutes."),
  }),
];

/** Emailing a code (sign-up or password reset): one a minute and 5 an hour per email, 20 an hour per address */
export const emailCodeLimiter = () => [
  rateLimit({
    windowMs: 60 * 1000,
    limit: 1,
    keyGenerator: (req) => emailOf(req),
    standardHeaders: true,
    legacyHeaders: false,
    message: tooMany("A code was just sent. Wait a minute before asking for another."),
  }),
  rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    keyGenerator: (req) => emailOf(req),
    standardHeaders: true,
    legacyHeaders: false,
    message: tooMany("Too many codes for this email. Try again in an hour."),
  }),
  rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? ""),
    standardHeaders: true,
    legacyHeaders: false,
    message: tooMany("Too many codes asked from your network. Try again in an hour."),
  }),
];
