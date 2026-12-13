import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { allow } from "../../middlewares/staff.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { adminAudit } from "./adminAudit.js";
import { listStaff, setStaffRole } from "./staff.service.js";

// Admin → Staff (super admins only).

const pid = (req: Request) => String(req.params.id);
const staffSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(254),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE"]),
});
const roleSchema = z.object({ role: z.enum(["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE", "USER"]) });

const router: ExpressRouter = Router();

router.get(
  "/staff",
  allow("SUPER_ADMIN"),
  asyncHandler(async (_req, res) => {
    const staff = await listStaff();
    res.json({
      success: true,
      staff: staff.map(({ twoFactorEnabledAt, ...s }) => ({ ...s, twoFactor: !!twoFactorEnabledAt })),
    });
  }),
);

router.post(
  "/staff",
  allow("SUPER_ADMIN"),
  validateBody(staffSchema),
  asyncHandler(async (req, res) => {
    const result = await setStaffRole(req.user!.id, { email: req.body.email }, req.body.role);
    await adminAudit(req, "staff.add", { type: "staff", id: result.id, label: result.email }, { from: result.from, to: result.to });
    res.status(201).json({ success: true, ...result });
  }),
);

router.patch(
  "/staff/:id",
  allow("SUPER_ADMIN"),
  validateBody(roleSchema),
  asyncHandler(async (req, res) => {
    const result = await setStaffRole(req.user!.id, { id: pid(req) }, req.body.role);
    await adminAudit(req, result.staff ? "staff.role" : "staff.remove", { type: "staff", id: result.id, label: result.email }, {
      from: result.from,
      to: result.to,
    });
    res.json({ success: true, ...result });
  }),
);

export default router;
