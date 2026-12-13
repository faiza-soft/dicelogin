import { Router, type Router as ExpressRouter } from "express";
import { isAuth } from "../../middlewares/isAuth.js";
import { allow, requireStaff, staffTwoFactorRequired } from "../../middlewares/staff.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { pagingFrom } from "../../shared/utils/paging.js";
import { listAdminLog } from "./adminAudit.js";
import { adminStats } from "./stats.service.js";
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
  asyncHandler(async (_req, res) => {
    res.json({ success: true, ...(await adminStats()) });
  }),
);

router.use(userRoutes);
router.use(workspaceRoutes);
router.use(staffRoutes);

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
