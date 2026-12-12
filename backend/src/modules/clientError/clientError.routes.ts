import { pageArgs, paged, pagingFrom } from "../../shared/utils/paging.js";
import { Router, type Router as ExpressRouter } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { allow, requireStaff } from "../../middlewares/staff.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import prisma from "../../database/prisma.js";
import { topLaunchErrors } from "../automation/launch.service.js";
import { adminAudit } from "../admin/adminAudit.js";

// Error reports from the desktop app (only when the person allows it in Settings):
//  launch — a profile that failed to open; crash — a part of the app stopped unexpectedly.
// No profile data, cookies or page addresses are sent — only the message and app/OS versions.

const KEEP_DAYS = 90;

const reportSchema = z.object({
  kind: z.enum(["launch", "crash"]),
  message: z.string().trim().min(1).max(2000),
  details: z.record(z.string(), z.union([z.string().max(2000), z.number(), z.boolean(), z.null()])).optional(),
  appVersion: z.string().trim().max(40).default(""),
  os: z.string().trim().max(80).default(""),
});

const reportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  message: { success: false, message: "Too many error reports." },
});

// ─── /api/client-errors (signed in) ───
export const clientErrorRouter: ExpressRouter = Router();
clientErrorRouter.use(isAuth);

clientErrorRouter.post(
  "/",
  reportLimiter,
  validateBody(z.object({ reports: z.array(reportSchema).min(1).max(20) })),
  asyncHandler(async (req, res) => {
    const reports = req.body.reports as z.infer<typeof reportSchema>[];
    await prisma.clientError.createMany({
      data: reports.map((r) => ({ ...r, details: r.details ?? undefined, userId: req.user!.id })),
    });
    if (Math.random() < 0.02) {
      await prisma.clientError.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 86400_000) } } });
    }
    res.status(201).json({ success: true, saved: reports.length });
  }),
);

// ─── /api/admin/errors (staff) ───
export const adminErrorRouter: ExpressRouter = Router();
adminErrorRouter.use(isAuth, requireStaff, allow("SUPER_ADMIN", "ADMIN", "SUPPORT"));

/** The list's filter: kind (launch / crash) and words in the message */
const errorFilter = (query: Record<string, unknown>) => {
  const kind = query.kind === "launch" || query.kind === "crash" ? query.kind : undefined;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 200) : "";
  return {
    ...(kind ? { kind } : {}),
    ...(q ? { message: { contains: q, mode: "insensitive" as const } } : {}),
  };
};

adminErrorRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const where = errorFilter(req.query);
    const since = new Date(Date.now() - 7 * 86400_000);
    const paging = pagingFrom(req.query, 50);
    const [items, total, lastWeek, byVersion, launchErrors] = await Promise.all([
      prisma.clientError.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...pageArgs(paging) }),
      prisma.clientError.count({ where }),
      prisma.clientError.groupBy({ by: ["kind"], where: { createdAt: { gte: since } }, _count: { _all: true } }),
      prisma.clientError.groupBy({
        by: ["appVersion"],
        where: { createdAt: { gte: since } },
        _count: { _all: true },
        orderBy: { _count: { appVersion: "desc" } },
        take: 10,
      }),
      topLaunchErrors(),
    ]);
    const userIds = [...new Set(items.map((i) => i.userId).filter((v): v is string => !!v))];
    const users = userIds.length ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, email: true } }) : [];
    const emailOf = new Map(users.map((u) => [u.id, u.email]));
    res.json({
      success: true,
      ...paged(
        items.map((i) => ({ ...i, userEmail: i.userId ? (emailOf.get(i.userId) ?? null) : null })),
        total,
        paging,
      ),
      lastWeek: Object.fromEntries(lastWeek.map((g) => [g.kind, g._count._all])),
      byVersion: byVersion.map((g) => ({ appVersion: g.appVersion || "unknown", count: g._count._all })),
      // every customer's failed opens (reported for all, not only those who allow error reports)
      launchErrors,
    });
  }),
);

// Fixed or not worth keeping: delete one report, or every report the list shows (same filter)
adminErrorRouter.delete(
  "/:id",
  allow("SUPER_ADMIN", "ADMIN"),
  asyncHandler(async (req, res) => {
    const e = await prisma.clientError.delete({ where: { id: String(req.params.id) }, select: { id: true, kind: true, message: true } });
    await adminAudit(req, "errors.delete", { type: "system", id: e.id, label: e.message.slice(0, 120) }, { kind: e.kind });
    res.json({ success: true });
  }),
);

adminErrorRouter.delete(
  "/",
  allow("SUPER_ADMIN", "ADMIN"),
  asyncHandler(async (req, res) => {
    const where = errorFilter(req.query);
    const { count } = await prisma.clientError.deleteMany({ where });
    await adminAudit(req, "errors.clear", { type: "system", label: "App errors" }, { ...where, deleted: count });
    res.json({ success: true, deleted: count });
  }),
);
