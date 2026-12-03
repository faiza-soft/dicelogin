import rateLimit from "express-rate-limit";

// সাধারণ API — শুধু অস্বাভাবিক flood আটকানো। আগে ১৫ মিনিটে ১০০ ছিল: dashboard-এ কয়েকটা page
// ঘুরলেই একজন সাধারণ user ছাড়িয়ে যেত ও logout হয়ে যেত (একই office IP-তে team হলে আরো দ্রুত)।
// Login / OTP-র কড়া সীমা নিচে আলাদা (loginLimiter)।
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

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // login + OTP request মিলিয়ে প্রতি IP-তে ১০টা
  standardHeaders: true,
  skip: () => process.env.NODE_ENV === "test", // automated test অনেকবার login করে
  legacyHeaders: false,
  message: {
    success: false,
    message:
      "Too many attempts. Try again after 15 minutes.",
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
