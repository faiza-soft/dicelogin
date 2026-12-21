import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";
import { messageEmailHtml, sendMessageEmail } from "../../shared/utils/sendEmail.js";
import { siteUrl } from "../../shared/utils/siteUrl.js";

// Emails from staff to customers: campaigns (Admin → Emails) and a letter to one person (the user's page).
// A campaign is sent in the background, about 5 a second. Every letter gets an EmailLog row *before* it
// goes out, and (campaign, account) is unique, so a restart carries on without sending anyone a second copy.

export type Audience = { plans?: string[]; verified?: boolean; activeDays?: number; userIds?: string[] };
export type CampaignKind = "news" | "service";

const GAP_MS = process.env.NODE_ENV === "test" ? 0 : 200;
const BATCH = 100;

// The same mailbox sends sign-up and password-reset codes, and its provider has a daily limit (Gmail: 500):
// campaigns stop at their own share of it, wait, and carry on when there's room again.
const DAY_MS = 86_400_000;
const ROOM_CHECK_MS = process.env.NODE_ENV === "test" ? 50 : 5 * 60_000;
export const campaignDailyLimit = () => {
  const n = Number(process.env.CAMPAIGN_DAILY_LIMIT);
  return Number.isInteger(n) && n > 0 ? n : 300;
};
/** Until fewer campaign letters than the limit went out in the last 24 hours */
const waitForRoom = async () => {
  while ((await prisma.emailLog.count({ where: { type: "campaign", createdAt: { gte: new Date(Date.now() - DAY_MS) } } })) >= campaignDailyLimit()) {
    await wait(ROOM_CHECK_MS);
  }
};

// ─── Unsubscribe ─────────────────────────────────────────────

const unsubscribeKey = () => `${process.env.JWT_SECRET ?? ""}:unsubscribe`;
export const unsubscribeToken = (userId: string) => crypto.createHmac("sha256", unsubscribeKey()).update(userId).digest("base64url").slice(0, 32);
export const unsubscribeUrl = (userId: string) => `${siteUrl()}/unsubscribe?u=${encodeURIComponent(userId)}&t=${unsubscribeToken(userId)}`;

export const unsubscribe = async (userId: string, token: string, optOut: boolean) => {
  const expected = Buffer.from(unsubscribeToken(userId));
  const given = Buffer.from(token);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given))
    throw new AppError("This unsubscribe link isn't valid. Open the newest email and try its link again.", 400, "BAD_LINK");
  const user = await prisma.user.updateMany({ where: { id: userId }, data: { marketingOptOut: optOut } });
  if (!user.count) throw new AppError("This unsubscribe link isn't valid.", 400, "BAD_LINK");
};

// ─── Who gets it ─────────────────────────────────────────────

/** Customers (never staff), not blocked; news skips anyone who unsubscribed */
export const audienceWhere = (audience: Audience, kind: CampaignKind): Prisma.UserWhereInput => {
  const and: Prisma.UserWhereInput[] = [{ role: "USER" }, { suspendedAt: null }];
  if (kind === "news") and.push({ marketingOptOut: false });
  if (audience.userIds?.length) and.push({ id: { in: audience.userIds } });
  if (audience.verified !== undefined) and.push({ isVerified: audience.verified });
  if (audience.plans?.length) {
    const paid = audience.plans.filter((p) => p !== "free");
    and.push({
      OR: [
        ...(paid.length ? [{ subscription: { planId: { in: paid }, status: "active" } }] : []),
        ...(audience.plans.includes("free") ? [{ subscription: null }, { subscription: { planId: "free" } }] : []),
      ],
    });
  }
  if (audience.activeDays) and.push({ devices: { some: { lastSeenAt: { gte: new Date(Date.now() - audience.activeDays * 86400_000) } } } });
  return { AND: and };
};

export const audienceCount = (audience: Audience, kind: CampaignKind) => prisma.user.count({ where: audienceWhere(audience, kind) });

/** {{email}} and {{name}} (the first part of the email, made friendly) */
export const fillLetter = (text: string, email: string) => {
  const first = email.split("@")[0]?.split(/[._+-]/)[0] ?? "";
  const name = /^[a-z]{2,}$/i.test(first) ? first[0].toUpperCase() + first.slice(1).toLowerCase() : "there";
  return text.replace(/\{\{\s*email\s*\}\}/gi, email).replace(/\{\{\s*name\s*\}\}/gi, name);
};

// ─── Campaigns ───────────────────────────────────────────────

const campaignSelect = {
  id: true,
  subject: true,
  body: true,
  audience: true,
  kind: true,
  status: true,
  total: true,
  sentCount: true,
  failedCount: true,
  createdByEmail: true,
  startedAt: true,
  sentAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const listCampaigns = async (opts: { status?: string; q?: string; paging: Paging }) => {
  const where: Prisma.EmailCampaignWhereInput = {};
  if (opts.status) where.status = opts.status;
  if (opts.q) where.subject = { contains: opts.q, mode: "insensitive" };
  const [items, total] = await Promise.all([
    prisma.emailCampaign.findMany({ where, select: campaignSelect, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...pageArgs(opts.paging) }),
    prisma.emailCampaign.count({ where }),
  ]);
  return paged(items, total, opts.paging);
};

export const getCampaign = async (id: string) => {
  const c = await prisma.emailCampaign.findUnique({ where: { id }, select: campaignSelect });
  if (!c) throw new AppError("Email not found", 404, "CAMPAIGN_NOT_FOUND");
  return c;
};

type CampaignInput = { subject: string; body: string; audience: Audience; kind: CampaignKind };

export const createCampaign = (staff: { id: string; email: string }, data: CampaignInput) =>
  prisma.emailCampaign.create({
    data: { ...data, audience: data.audience as Prisma.InputJsonValue, createdById: staff.id, createdByEmail: staff.email },
    select: campaignSelect,
  });

const draftOnly = async (id: string) => {
  const c = await getCampaign(id);
  if (c.status !== "draft") throw new AppError("This email has been sent; it can't be changed.", 400, "NOT_DRAFT");
  return c;
};

export const updateCampaign = async (id: string, data: Partial<CampaignInput>) => {
  await draftOnly(id);
  return prisma.emailCampaign.update({
    where: { id },
    data: { ...data, ...(data.audience ? { audience: data.audience as Prisma.InputJsonValue } : {}) },
    select: campaignSelect,
  });
};

export const deleteCampaign = async (id: string) => {
  const c = await draftOnly(id);
  await prisma.emailCampaign.delete({ where: { id } });
  return c;
};

/** The letter as the first person in the audience would get it, for the preview */
export const previewHtml = (subject: string, body: string, kind: CampaignKind, email: string) =>
  messageEmailHtml(fillLetter(subject, email), fillLetter(body, email), kind === "news" ? `${siteUrl()}/unsubscribe` : undefined);

export const sendTest = async (id: string, to: string) => {
  const c = await getCampaign(id);
  try {
    await sendMessageEmail(to, `[Test] ${fillLetter(c.subject, to)}`, fillLetter(c.body, to), c.kind === "news" ? `${siteUrl()}/unsubscribe` : undefined);
  } catch (err) {
    console.error("Test email failed:", err);
    throw new AppError("The test email couldn't be sent — check the email settings (Admin → System).", 502, "EMAIL_FAILED");
  }
};

/** Start sending: the count is fixed now, the letters go out in the background */
export const startCampaign = async (id: string) => {
  const c = await draftOnly(id);
  const total = await audienceCount(c.audience as Audience, c.kind as CampaignKind);
  if (!total) throw new AppError("Nobody matches who this email is for.", 400, "NO_AUDIENCE");
  const started = await prisma.emailCampaign.updateMany({
    where: { id, status: "draft" },
    data: { status: "sending", total, startedAt: new Date() },
  });
  if (!started.count) throw new AppError("This email is already being sent.", 409, "ALREADY_SENDING");
  const run = runCampaign(id);
  return { campaign: await getCampaign(id), run };
};

const running = new Map<string, Promise<void>>();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Send what's left of a campaign. Safe to call twice: the second call joins the first. */
export const runCampaign = (id: string): Promise<void> => {
  const already = running.get(id);
  if (already) return already;
  const job = sendRest(id)
    .catch(async (err) => {
      console.error(`Email ${id} stopped:`, err);
      await prisma.emailCampaign.update({ where: { id }, data: { status: "failed" } }).catch(() => undefined);
    })
    .finally(() => running.delete(id));
  running.set(id, job);
  return job;
};

const sendRest = async (id: string) => {
  const c = await prisma.emailCampaign.findUnique({ where: { id } });
  if (!c || c.status !== "sending") return;
  const where = audienceWhere(c.audience as Audience, c.kind as CampaignKind);
  let cursor: string | undefined;
  for (;;) {
    const users = await prisma.user.findMany({
      where,
      select: { id: true, email: true },
      orderBy: { id: "asc" },
      take: BATCH,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    if (!users.length) break;
    cursor = users[users.length - 1].id;
    const done = new Set(
      (await prisma.emailLog.findMany({ where: { campaignId: id, userId: { in: users.map((u) => u.id) } }, select: { userId: true } })).map((l) => l.userId),
    );
    for (const u of users) {
      if (done.has(u.id)) continue;
      await waitForRoom();
      // the row first: if a second server got here first, the unique key stops this one
      let logId: string;
      try {
        logId = (await prisma.emailLog.create({ data: { to: u.email, userId: u.id, subject: c.subject, type: "campaign", campaignId: id, status: "pending", sentBy: c.createdByEmail } })).id;
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") continue;
        throw err;
      }
      let error = "";
      try {
        await sendMessageEmail(u.email, fillLetter(c.subject, u.email), fillLetter(c.body, u.email), c.kind === "news" ? unsubscribeUrl(u.id) : undefined);
      } catch (err) {
        error = err instanceof Error ? err.message.slice(0, 300) : "Couldn't send";
      }
      await prisma.$transaction([
        prisma.emailLog.update({ where: { id: logId }, data: { status: error ? "failed" : "sent", error } }),
        prisma.emailCampaign.update({ where: { id }, data: error ? { failedCount: { increment: 1 } } : { sentCount: { increment: 1 } } }),
      ]);
      if (GAP_MS) await wait(GAP_MS);
    }
  }
  await prisma.emailCampaign.update({ where: { id }, data: { status: "sent", sentAt: new Date() } });
};

/** After a restart: letters cut off mid-send are marked unknown (never sent twice), then sending carries on */
export const resumeCampaigns = async () => {
  const sending = await prisma.emailCampaign.findMany({ where: { status: "sending" }, select: { id: true } });
  for (const { id } of sending) {
    const cut = await prisma.emailLog.updateMany({ where: { campaignId: id, status: "pending" }, data: { status: "failed", error: "The server restarted while sending; it may or may not have arrived." } });
    if (cut.count) await prisma.emailCampaign.update({ where: { id }, data: { failedCount: { increment: cut.count } } });
    void runCampaign(id);
  }
  return sending.length;
};

// ─── One person ──────────────────────────────────────────────

export const sendDirect = async (staff: { email: string }, userId: string, subject: string, body: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  let error = "";
  try {
    await sendMessageEmail(user.email, fillLetter(subject, user.email), fillLetter(body, user.email));
  } catch (err) {
    error = err instanceof Error ? err.message.slice(0, 300) : "Couldn't send";
  }
  await prisma.emailLog.create({ data: { to: user.email, userId: user.id, subject, type: "direct", status: error ? "failed" : "sent", error, sentBy: staff.email } });
  if (error) throw new AppError(`The email couldn't be sent: ${error}`, 502, "EMAIL_FAILED");
  return user;
};

// ─── The log ─────────────────────────────────────────────────

export const listEmailLog = async (opts: { q?: string; type?: string; status?: string; campaignId?: string; userId?: string; paging: Paging }) => {
  const where: Prisma.EmailLogWhereInput = {};
  if (opts.type) where.type = opts.type;
  if (opts.status) where.status = opts.status;
  if (opts.campaignId) where.campaignId = opts.campaignId;
  if (opts.userId) where.userId = opts.userId;
  if (opts.q) where.OR = [{ to: { contains: opts.q, mode: "insensitive" } }, { subject: { contains: opts.q, mode: "insensitive" } }];
  const [items, total] = await Promise.all([
    prisma.emailLog.findMany({
      where,
      select: { id: true, to: true, userId: true, subject: true, type: true, campaignId: true, status: true, error: true, sentBy: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...pageArgs(opts.paging),
    }),
    prisma.emailLog.count({ where }),
  ]);
  return paged(items, total, opts.paging);
};
