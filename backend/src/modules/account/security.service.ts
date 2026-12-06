import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";
import prisma from "../../database/prisma.js";
import { sendSecurityEmail } from "../../shared/utils/sendEmail.js";
import type { ClientInfo } from "../../shared/utils/clientInfo.js";

// Sign-in history (Account → Security) and security emails.

export type LoginResult = "ok" | "wrong_password" | "2fa_required" | "2fa_failed" | "blocked";

const KEEP_DAYS = 180;
const FAILED_WINDOW_MS = 15 * 60 * 1000;
const FAILED_LIMIT = 5;
const FAILED_ALERT_EVERY_MS = 60 * 60 * 1000;

// one "many failed sign-ins" email per hour per account (one server; resets on restart, which is fine)
const lastFailedAlert = new Map<string, number>();

export type AlertKind = "new_device" | "password_changed" | "2fa_off" | "failed_signins" | "api_key_created";

const ALERT_COPY: Record<AlertKind, { subject: string; title: string; body: string }> = {
  new_device: {
    subject: "New sign-in to your DiceLogin account",
    title: "New sign-in",
    body: "Your account was used to sign in on a device we haven't seen before.",
  },
  password_changed: {
    subject: "Your DiceLogin password was changed",
    title: "Password changed",
    body: "The password of your DiceLogin account was just changed. Other devices were signed out.",
  },
  "2fa_off": {
    subject: "Two-step sign-in was turned off",
    title: "Two-step sign-in is off",
    body: "Two-step sign-in was turned off for your DiceLogin account. Signing in now needs only your password.",
  },
  failed_signins: {
    subject: "Several failed sign-ins to your DiceLogin account",
    title: "Failed sign-ins",
    body: "Someone tried to sign in to your account several times with a wrong password or code.",
  },
  api_key_created: {
    subject: "A DiceLogin API key was created",
    title: "New API key",
    body: "An API key was created for your DiceLogin workspace. It can change profiles without signing in.",
  },
};

/** Email the account owner about a security event — never throws, never blocks the request */
export const securityAlert = (userId: string, kind: AlertKind, details: Record<string, string | null | undefined> = {}) => {
  void (async () => {
    if (!process.env.EMAIL_USER) return;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, securityAlerts: true } });
    if (!user?.securityAlerts) return;
    const lines = Object.entries(details)
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}: ${v}`);
    const c = ALERT_COPY[kind];
    await sendSecurityEmail(user.email, c.subject, c.title, c.body, [...lines, `Time: ${new Date().toUTCString()}`]);
  })().catch((err) => console.error("security email failed:", (err as Error).message));
};

/** Record one sign-in attempt; sends the new-device / many-failures emails */
export const recordLogin = async (e: {
  userId: string | null;
  email: string;
  result: LoginResult;
  twoFactor?: boolean;
  info: Pick<ClientInfo, "name" | "client" | "ip">;
}) => {
  try {
    const device = e.info.name.slice(0, 80);
    const client = e.info.client;
    const ip = e.info.ip?.slice(0, 64) ?? null;

    // seen before = an earlier successful sign-in from the same device name and app
    const seenBefore =
      e.result === "ok" && e.userId
        ? !!(await prisma.loginEvent.findFirst({ where: { userId: e.userId, result: "ok", device, client }, select: { id: true } }))
        : true;
    const firstEver = e.result === "ok" && e.userId ? !(await prisma.loginEvent.findFirst({ where: { userId: e.userId }, select: { id: true } })) : false;

    await prisma.loginEvent.create({
      data: { userId: e.userId, email: e.email.slice(0, 200), result: e.result, twoFactor: !!e.twoFactor, ip, device, client },
    });

    if (e.userId && e.result === "ok" && !seenBefore && !firstEver) {
      securityAlert(e.userId, "new_device", { Device: device, App: client === "desktop" ? "DiceLogin app" : "Web", "IP address": ip });
    }
    if (e.userId && (e.result === "wrong_password" || e.result === "2fa_failed")) {
      const failed = await prisma.loginEvent.count({
        where: { userId: e.userId, result: { in: ["wrong_password", "2fa_failed"] }, createdAt: { gte: new Date(Date.now() - FAILED_WINDOW_MS) } },
      });
      const last = lastFailedAlert.get(e.userId) ?? 0;
      if (failed >= FAILED_LIMIT && Date.now() - last > FAILED_ALERT_EVERY_MS) {
        lastFailedAlert.set(e.userId, Date.now());
        securityAlert(e.userId, "failed_signins", { "Failed attempts (15 min)": String(failed), "Last IP address": ip });
      }
    }
    // keep the table small now and then
    if (Math.random() < 0.01) {
      await prisma.loginEvent.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 86400_000) } } });
    }
  } catch (err) {
    // history must never break signing in
    console.error("login history failed:", (err as Error).message);
  }
};

export const loginHistory = async (userId: string, paging: Paging) => {
  const [items, total] = await Promise.all([
    prisma.loginEvent.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, result: true, twoFactor: true, ip: true, device: true, client: true, createdAt: true },
      ...pageArgs(paging),
    }),
    prisma.loginEvent.count({ where: { userId } }),
  ]);
  return paged(items, total, paging);
};

export const alertSettings = async (userId: string) =>
  (await prisma.user.findUnique({ where: { id: userId }, select: { securityAlerts: true } }))?.securityAlerts ?? true;

export const setAlertSettings = (userId: string, on: boolean) =>
  prisma.user.update({ where: { id: userId }, data: { securityAlerts: on }, select: { securityAlerts: true } });
