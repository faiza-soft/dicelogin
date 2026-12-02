import { Router, type Router as ExpressRouter } from "express";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_MANAGE, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { clampDays, usageCsv, usageStats } from "./usage.service.js";

// Usage statistics — /api/usage (workspace owner and admins)

const router: ExpressRouter = Router();
router.use(isAuth, withWorkspace, requireRole(...CAN_MANAGE));

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await usageStats(req.ws!.ownerId, clampDays(req.query.days))) });
  }),
);

router.get(
  "/sessions.csv",
  asyncHandler(async (req, res) => {
    const days = clampDays(req.query.days);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="dicelogin-usage-${days}d.csv"`);
    res.send("﻿" + (await usageCsv(req.ws!.ownerId, days)));
  }),
);

export default router;
