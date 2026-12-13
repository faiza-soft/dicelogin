import { Router, type Router as ExpressRouter } from "express";
import { isAuth } from "../../middlewares/isAuth.js";
import { allow, requireStaff, staffTwoFactorRequired, type StaffRole } from "../../middlewares/staff.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { pagingFrom } from "../../shared/utils/paging.js";
import { adminAudit, listAdminLog } from "./adminAudit.js";
import { adminCounts, adminStats } from "./stats.service.js";
import { EXPORT_KINDS, streamCsv, type ExportKind } from "./export.service.js";
import AppError from "../../shared/errors/AppError.js";
import emailRoutes from "./emails.routes.js";
import staffRoutes from "./staff.routes.js";
import userRoutes from "./users.routes.js";
import workspaceRoutes from "./workspaces.routes.js";

// Admin area — /api/admin (DiceLogin staff only, two-step sign-in required).
// Non-staff get 404, so the area isn't advertised. Users, workspaces and staff live in their own files.

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

const router: ExpressRouter = Router();
router.use(isAuth, requireStaff);

router.get(
  "/me",
  asyncHandler(async (req, res) => {
    res.json({ success: true, role: req.user!.role, twoFactorRequired: await staffTwoFactorRequired() });
  }),
);

router.get(
  "/stats",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await adminStats(req.user!.role as StaffRole, req.user!.id)) });
  }),
);

// What waits for this staff member (sidebar badges) — asked for every minute, so only counts
router.get(
  "/counts",
  asyncHandler(async (req, res) => {
    res.json({ success: true, counts: await adminCounts(req.user!.role as StaffRole, req.user!.id) });
  }),
);

// CSV of a list, with the page's filters. Accounts: super admins and admins; money lists: who can see billing.
const EXPORT_ROLES: Record<ExportKind, StaffRole[]> = {
  users: ["SUPER_ADMIN", "ADMIN"],
  invoices: ["SUPER_ADMIN", "ADMIN", "FINANCE"],
  payments: ["SUPER_ADMIN", "ADMIN", "FINANCE"],
  subscriptions: ["SUPER_ADMIN", "ADMIN", "FINANCE"],
};
router.get(
  "/export/:kind",
  asyncHandler(async (req, res) => {
    const kind = EXPORT_KINDS.find((k) => k === req.params.kind);
    if (!kind) throw new AppError("Nothing to export by that name", 404, "NOT_FOUND");
    if (!EXPORT_ROLES[kind].includes(req.user!.role as StaffRole)) throw new AppError("Your role can't export this list.", 403, "FORBIDDEN");
    const filters = {
      q: str(req.query.q, 254),
      status: str(req.query.status, 20)?.replace(/^blocked$/, kind === "users" ? "suspended" : "blocked"),
      role: str(req.query.role, 20),
    };
    const { rows, capped } = await streamCsv(res, kind, filters);
    await adminAudit(req, `export.${kind}`, { type: "system", label: `${rows} rows` }, { rows, capped, ...filters });
  }),
);

router.use(userRoutes);
router.use(workspaceRoutes);
router.use(staffRoutes);
router.use(emailRoutes);

// ─── Admin log ───
router.get(
  "/log",
  allow("SUPER_ADMIN", "ADMIN"),
  asyncHandler(async (req, res) => {
    // Admins see only their own actions; super admins see everyone's
    const actorId = req.user!.role === "SUPER_ADMIN" ? str(req.query.actor, 40) : req.user!.id;
    res.json({
      success: true,
      ...(await listAdminLog({
        paging: pagingFrom(req.query),
        actorId,
        action: str(req.query.action, 40),
        targetId: str(req.query.target, 40),
      })),
    });
  }),
);

export default router;
