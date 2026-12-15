import os from "os";
import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import prisma from "../../database/prisma.js";
import { isAuth } from "../../middlewares/isAuth.js";
import { allow, requireStaff } from "../../middlewares/staff.js";
import { validateBody } from "../../middlewares/validate.js";
import { patchSchema } from "../../shared/utils/patchSchema.js";
import AppError from "../../shared/errors/AppError.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { readAccessToken } from "../../shared/utils/authTransport.js";
import { verifyAccessToken } from "../../shared/utils/jwt.js";
import { moveJob, startMove, storedImageCounts } from "../../shared/storage/moveToCloud.js";
import { cloudImages } from "../../shared/storage/cloudinary.js";
import { adminAudit } from "../admin/adminAudit.js";
import { alertStaff } from "./staffAlerts.js";
import { compareVersions, getSetting, getSiteSettings, setSetting, type SiteSettings } from "./settings.js";
import { pageArgs, paged, pagingFrom } from "../../shared/utils/paging.js";

// Announcements, desktop releases, abuse reports and system health.

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const pid = (req: Request) => String(req.params.id);
const VERSION_RE = /^\d+\.\d+\.\d+$/;

/** Live announcements for a surface (desktop app or website) */
const liveAnnouncements = (audience: "desktop" | "web") => {
  const now = new Date();
  return prisma.announcement.findMany({
    where: {
      active: true,
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      audience: { in: ["all", audience] },
    },
    select: { id: true, title: true, body: true, level: true, startsAt: true },
    orderBy: { startsAt: "desc" },
    take: 5,
  });
};

const latestRelease = () =>
  prisma.appRelease.findFirst({
    where: { publishedAt: { lte: new Date() } },
    orderBy: { publishedAt: "desc" },
    select: { version: true, notes: true, downloadUrl: true, downloads: true, publishedAt: true },
  });

// ─── Public — mounted on /api/public ─────────────────────────
export const systemPublicRouter: ExpressRouter = Router();

systemPublicRouter.get(
  "/status",
  asyncHandler(async (req, res) => {
    const audience = req.query.audience === "desktop" ? "desktop" : "web";
    const [maintenance, minimumDesktopVersion, latest, announcements] = await Promise.all([
      getSetting("maintenance"),
      getSetting("minimumDesktopVersion"),
      latestRelease(),
      liveAnnouncements(audience),
    ]);
    const version = str(req.query.version, 20);
    res.set("Cache-Control", "public, max-age=60");
    res.json({
      success: true,
      maintenance,
      minimumDesktopVersion,
      latest,
      announcements,
      // desktop sends its version: must it update before it can be used?
      ...(version ? { updateRequired: compareVersions(version, minimumDesktopVersion) < 0 } : {}),
    });
  }),
);

// Contact address and social links for the website (staff change them in Admin → Settings)
systemPublicRouter.get(
  "/site",
  asyncHandler(async (_req, res) => {
    const { contactEmail, social } = await getSiteSettings();
    res.set("Cache-Control", "public, max-age=60");
    res.json({ success: true, contactEmail, social });
  }),
);

const reportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  message: { success: false, message: "Too many reports. Please try again later." },
});

const reportSchema = z.object({
  reporterEmail: z.string().trim().email("Enter your email").max(254),
  targetEmail: z.string().trim().email().max(254).optional().or(z.literal("")),
  category: z.enum(["fraud", "spam", "account-takeover", "other"]).default("other"),
  details: z.string().trim().min(20, "Tell us a bit more (at least 20 characters)").max(5000),
});

systemPublicRouter.post(
  "/abuse",
  reportLimiter,
  validateBody(reportSchema),
  asyncHandler(async (req, res) => {
    // signed in? remember who reported (optional)
    let reporterId: string | null = null;
    const token = readAccessToken(req);
    if (token) {
      try {
        reporterId = verifyAccessToken(token).id;
      } catch {
        /* not signed in */
      }
    }
    const target = req.body.targetEmail
      ? await prisma.user.findFirst({ where: { email: { equals: req.body.targetEmail, mode: "insensitive" } }, select: { id: true } })
      : null;
    await prisma.abuseReport.create({
      data: {
        reporterEmail: req.body.reporterEmail,
        reporterId,
        targetEmail: req.body.targetEmail || null,
        targetUserId: target?.id ?? null,
        category: req.body.category,
        details: req.body.details,
        ip: (req.ip ?? "").slice(0, 64) || null,
      },
    });
    alertStaff(
      "New abuse report",
      "Someone reported abuse",
      `${req.body.reporterEmail} sent a ${req.body.category} report${req.body.targetEmail ? ` about ${req.body.targetEmail}` : ""}.`,
      [req.body.details.slice(0, 300)],
      { path: "/admin/abuse", label: "Open Admin → Abuse reports" },
    );
    res.status(201).json({ success: true, message: "Thank you. We review every report." });
  }),
);

// ─── Signed-in banners — /api/announcements ──────────────────
export const announcementsRouter: ExpressRouter = Router();
announcementsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, announcements: await liveAnnouncements(req.query.audience === "desktop" ? "desktop" : "web") });
  }),
);

// ─── Staff — /api/admin/system ───────────────────────────────
export const adminSystemRouter: ExpressRouter = Router();
adminSystemRouter.use(isAuth, requireStaff);

const ADMINS = allow("SUPER_ADMIN", "ADMIN");

// Announcements
const announcementSchema = z.object({
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(3).max(2000),
  level: z.enum(["info", "warning", "critical"]).default("info"),
  audience: z.enum(["all", "desktop", "web"]).default("all"),
  startsAt: z.coerce.date().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  active: z.boolean().default(true),
});

adminSystemRouter.get(
  "/announcements",
  ADMINS,
  asyncHandler(async (_req, res) => {
    res.json({ success: true, announcements: await prisma.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 200 }) });
  }),
);
adminSystemRouter.post(
  "/announcements",
  ADMINS,
  validateBody(announcementSchema),
  asyncHandler(async (req, res) => {
    const a = await prisma.announcement.create({ data: { ...req.body, createdBy: req.user!.email } });
    await adminAudit(req, "announcement.create", { type: "system", id: a.id, label: a.title }, { audience: a.audience, level: a.level });
    res.status(201).json({ success: true, announcement: a });
  }),
);
adminSystemRouter.patch(
  "/announcements/:id",
  ADMINS,
  validateBody(patchSchema(announcementSchema)),
  asyncHandler(async (req, res) => {
    const a = await prisma.announcement.update({ where: { id: pid(req) }, data: req.body });
    await adminAudit(req, "announcement.update", { type: "system", id: a.id, label: a.title }, { active: a.active });
    res.json({ success: true, announcement: a });
  }),
);
adminSystemRouter.delete(
  "/announcements/:id",
  ADMINS,
  asyncHandler(async (req, res) => {
    const a = await prisma.announcement.delete({ where: { id: pid(req) } });
    await adminAudit(req, "announcement.delete", { type: "system", id: a.id, label: a.title });
    res.json({ success: true });
  }),
);

// Releases and the minimum desktop version
// https only: .url() alone also takes javascript: and other schemes, and these links end up on the download page
const releaseLink = z
  .string()
  .trim()
  .max(500)
  .regex(/^https:\/\/[^\s]+$/i, "Enter the installer's https link")
  .or(z.literal(""));
/** The installer for each system; empty ones are left out */
export const DOWNLOAD_KEYS = ["windows", "macArm64", "macX64", "linuxAppImage", "linuxDeb"] as const;
const downloadsSchema = z
  .object(Object.fromEntries(DOWNLOAD_KEYS.map((k) => [k, releaseLink.optional()])) as Record<(typeof DOWNLOAD_KEYS)[number], z.ZodOptional<typeof releaseLink>>)
  .strict()
  .default({})
  .transform((d) => Object.fromEntries(Object.entries(d).filter(([, v]) => !!v)) as Record<string, string>);

export const releaseSchema = z
  .object({
    version: z.string().trim().regex(VERSION_RE, "Use a version like 1.2.0"),
    notes: z.string().trim().max(5000).default(""),
    // the Windows installer — older apps and pages read this one
    downloadUrl: releaseLink.default(""),
    downloads: downloadsSchema,
  })
  .transform((r) => {
    const downloads = { ...r.downloads };
    if (r.downloadUrl && !downloads.windows) downloads.windows = r.downloadUrl;
    return { ...r, downloadUrl: r.downloadUrl || downloads.windows || "", downloads };
  });

adminSystemRouter.get(
  "/releases",
  ADMINS,
  asyncHandler(async (_req, res) => {
    const [releases, minimumDesktopVersion] = await Promise.all([
      prisma.appRelease.findMany({ orderBy: { publishedAt: "desc" }, take: 100 }),
      getSetting("minimumDesktopVersion"),
    ]);
    res.json({ success: true, releases, minimumDesktopVersion });
  }),
);
adminSystemRouter.post(
  "/releases",
  ADMINS,
  validateBody(releaseSchema),
  asyncHandler(async (req, res) => {
    const exists = await prisma.appRelease.findUnique({ where: { version: req.body.version } });
    if (exists) throw new AppError("That version is already listed.", 409, "RELEASE_EXISTS");
    const r = await prisma.appRelease.create({ data: { ...req.body, createdBy: req.user!.email } });
    await adminAudit(req, "release.create", { type: "system", id: r.id, label: r.version });
    res.status(201).json({ success: true, release: r });
  }),
);
// notes and installer links can be fixed later; the version number stays
const releaseEditSchema = z
  .object({ notes: z.string().trim().max(5000), downloadUrl: releaseLink.default(""), downloads: downloadsSchema })
  .transform((r) => {
    const downloads = { ...r.downloads };
    if (r.downloadUrl && !downloads.windows) downloads.windows = r.downloadUrl;
    return { ...r, downloadUrl: r.downloadUrl || downloads.windows || "", downloads };
  });

adminSystemRouter.put(
  "/releases/:id",
  ADMINS,
  validateBody(releaseEditSchema),
  asyncHandler(async (req, res) => {
    const r = await prisma.appRelease.update({ where: { id: pid(req) }, data: req.body });
    await adminAudit(req, "release.update", { type: "system", id: r.id, label: r.version });
    res.json({ success: true, release: r });
  }),
);

adminSystemRouter.delete(
  "/releases/:id",
  ADMINS,
  asyncHandler(async (req, res) => {
    const r = await prisma.appRelease.delete({ where: { id: pid(req) } });
    await adminAudit(req, "release.delete", { type: "system", id: r.id, label: r.version });
    res.json({ success: true });
  }),
);
adminSystemRouter.put(
  "/minimum-version",
  ADMINS,
  validateBody(z.object({ version: z.string().trim().regex(VERSION_RE, "Use a version like 1.2.0") })),
  asyncHandler(async (req, res) => {
    const latest = await latestRelease();
    if (latest && compareVersions(req.body.version, latest.version) > 0) {
      throw new AppError("The minimum can't be newer than the latest release.", 400, "VERSION_TOO_NEW");
    }
    const from = await getSetting("minimumDesktopVersion");
    await setSetting("minimumDesktopVersion", req.body.version, req.user!.email);
    await adminAudit(req, "release.minimum", { type: "system", label: req.body.version }, { from, to: req.body.version });
    res.json({ success: true });
  }),
);

// Abuse reports
adminSystemRouter.get(
  "/abuse",
  allow("SUPER_ADMIN", "ADMIN", "SUPPORT"),
  asyncHandler(async (req, res) => {
    const status = str(req.query.status, 20);
    const where = status ? { status } : {};
    const paging = pagingFrom(req.query);
    const [items, total] = await Promise.all([
      prisma.abuseReport.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...pageArgs(paging) }),
      prisma.abuseReport.count({ where }),
    ]);
    res.json({ success: true, ...paged(items, total, paging) });
  }),
);
adminSystemRouter.patch(
  "/abuse/:id",
  allow("SUPER_ADMIN", "ADMIN", "SUPPORT"),
  validateBody(z.object({ status: z.enum(["new", "investigating", "resolved", "dismissed"]), resolution: z.string().trim().max(2000).default("") })),
  asyncHandler(async (req, res) => {
    const r = await prisma.abuseReport.update({
      where: { id: pid(req) },
      data: { status: req.body.status, resolution: req.body.resolution, handledBy: req.user!.email },
    });
    await adminAudit(req, "abuse.update", { type: "user", id: r.targetUserId, label: r.targetEmail ?? r.reporterEmail }, {
      status: r.status,
    });
    res.json({ success: true, report: r });
  }),
);

// Security: must staff use two-step sign-in?
adminSystemRouter.get(
  "/security",
  ADMINS,
  asyncHandler(async (_req, res) => {
    res.json({ success: true, security: await getSetting("security") });
  }),
);
adminSystemRouter.put(
  "/security",
  allow("SUPER_ADMIN"),
  validateBody(z.object({ staffTwoFactor: z.boolean() })),
  asyncHandler(async (req, res) => {
    // turning it on without 2FA would lock this super admin out of the page that turns it off
    if (req.body.staffTwoFactor && !req.user!.twoFactor) {
      throw new AppError("Turn on two-step sign-in for your own account first (Account → Security).", 400, "OWN_2FA_FIRST");
    }
    await setSetting("security", { staffTwoFactor: req.body.staffTwoFactor }, req.user!.email);
    await adminAudit(req, req.body.staffTwoFactor ? "security.staff-2fa.on" : "security.staff-2fa.off", { type: "system", label: "Staff two-step sign-in" });
    res.json({ success: true, security: { staffTwoFactor: req.body.staffTwoFactor } });
  }),
);

// Site settings
// a link must be http(s): javascript: and other schemes never reach the footer
const link = z
  .string()
  .trim()
  .max(300)
  .regex(/^https?:\/\/[^\s]+$/i, "Enter a full link, starting with https://")
  .or(z.literal(""));
const siteSchema = z.object({
  contactEmail: z.string().trim().toLowerCase().email("Enter the contact email").max(254),
  alertEmail: z.string().trim().toLowerCase().email("Enter a valid alert email").max(254).or(z.literal("")),
  billingInstructions: z.string().trim().max(3000),
  social: z.object({ x: link, facebook: link, linkedin: link, youtube: link, github: link, discord: link, telegram: link }),
}) satisfies z.ZodType<SiteSettings>;

adminSystemRouter.get(
  "/site",
  ADMINS,
  asyncHandler(async (_req, res) => {
    res.json({
      success: true,
      site: await getSiteSettings(),
      // what applies while a field is empty
      fallbacks: {
        alertEmail: process.env.BILLING_ALERT_EMAIL?.trim() || null,
        billingInstructions: process.env.BILLING_INSTRUCTIONS?.trim() || null,
      },
    });
  }),
);
adminSystemRouter.put(
  "/site",
  ADMINS,
  validateBody(siteSchema),
  asyncHandler(async (req, res) => {
    const before = await getSiteSettings();
    const next = req.body as SiteSettings;
    await setSetting("site", next, req.user!.email);
    const changed = (Object.keys(next) as (keyof SiteSettings)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(next[k]));
    await adminAudit(req, "settings.site", { type: "system", label: "Site settings" }, { changed });
    res.json({ success: true, site: await getSiteSettings() });
  }),
);

// Health and maintenance
const startedAt = Date.now();

adminSystemRouter.get(
  "/health",
  ADMINS,
  asyncHandler(async (_req, res) => {
    const t = Date.now();
    let dbMs: number | null = null;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbMs = Date.now() - t;
    } catch {
      dbMs = null;
    }
    const [maintenance, openTickets, newReports, openInvoices] = await Promise.all([
      getSetting("maintenance"),
      prisma.supportTicket.count({ where: { status: "open" } }),
      prisma.abuseReport.count({ where: { status: "new" } }),
      prisma.invoice.count({ where: { status: "open" } }),
    ]);
    res.json({
      success: true,
      database: { ok: dbMs !== null, ms: dbMs },
      server: {
        uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        node: process.version,
        memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        load: os.loadavg()[0],
        env: process.env.NODE_ENV ?? "development",
      },
      email: { configured: !!(process.env.EMAIL_USER && process.env.EMAIL_PASS) },
      encryption: { configured: !!process.env.DATA_ENCRYPTION_KEY },
      billingInstructions: !!((await getSiteSettings()).billingInstructions || process.env.BILLING_INSTRUCTIONS?.trim()),
      maintenance,
      queues: { openTickets, newReports, openInvoices },
    });
  }),
);

// Pictures still kept in the database: how many, and moving them to Cloudinary (super admins)
adminSystemRouter.get(
  "/stored-images",
  ADMINS,
  asyncHandler(async (_req, res) => {
    res.json({ success: true, cloud: cloudImages(), counts: await storedImageCounts(), job: moveJob() });
  }),
);
adminSystemRouter.post(
  "/stored-images/move",
  allow("SUPER_ADMIN"),
  asyncHandler(async (req, res) => {
    if (!cloudImages()) throw new AppError("Cloudinary isn't set up on this server, so there's nowhere to move the pictures to.", 400, "NO_CLOUD");
    const counts = await storedImageCounts();
    if (!startMove(req.user!.email)) throw new AppError("The pictures are already being moved.", 409, "ALREADY_RUNNING");
    await adminAudit(req, "images.move", { type: "system", label: "Cloudinary" }, counts);
    res.json({ success: true, job: moveJob() });
  }),
);

adminSystemRouter.put(
  "/maintenance",
  allow("SUPER_ADMIN"),
  validateBody(z.object({ enabled: z.boolean(), message: z.string().trim().max(300).default("") })),
  asyncHandler(async (req, res) => {
    await setSetting("maintenance", { enabled: req.body.enabled, message: req.body.message }, req.user!.email);
    await adminAudit(req, req.body.enabled ? "maintenance.on" : "maintenance.off", { type: "system", label: "Maintenance mode" }, {
      message: req.body.message,
    });
    res.json({ success: true });
  }),
);

// ─── Fingerprint checker (website /check) — where this visitor's IP is ───

const ipCache = new Map<string, { at: number; data: Record<string, unknown> }>();

systemPublicRouter.get(
  "/ip",
  asyncHandler(async (req, res) => {
    const ip = (req.ip ?? "").replace(/^::ffff:/, "");
    res.set("Cache-Control", "no-store");
    const hit = ipCache.get(ip);
    if (hit && Date.now() - hit.at < 10 * 60 * 1000) {
      res.json({ success: true, ip, ...hit.data });
      return;
    }
    let data: Record<string, unknown> = {};
    const local = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd)/.test(ip);
    if (ip && !local) {
      try {
        const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(5000) });
        const j = (await r.json()) as {
          success?: boolean;
          country?: string;
          country_code?: string;
          city?: string;
          timezone?: { id?: string };
          connection?: { isp?: string; org?: string };
        };
        if (j.success !== false) {
          data = {
            country: j.country ?? null,
            countryCode: j.country_code ?? null,
            city: j.city ?? null,
            timezone: j.timezone?.id ?? null,
            isp: j.connection?.isp ?? j.connection?.org ?? null,
          };
        }
      } catch {
        /* lookup unavailable — the page still shows the IP */
      }
    }
    if (ipCache.size > 5000) ipCache.clear();
    ipCache.set(ip, { at: Date.now(), data });
    res.json({ success: true, ip, local, ...data });
  }),
);
