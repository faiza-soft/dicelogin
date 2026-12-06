import { pagingFrom } from "../../shared/utils/paging.js";
import { Router, type Router as ExpressRouter } from "express";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_MANAGE, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { auditActors, listAudit } from "./audit.service.js";

// Audit log — /api/audit (Owner / Admin)

const CATEGORIES = new Set(["profile", "group", "proxy", "member", "team", "extension"]);
const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

const router: ExpressRouter = Router();
router.use(isAuth, withWorkspace, requireRole(...CAN_MANAGE));

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const category = str(req.query.category, 20);
    const result = await listAudit(req.ws!.ownerId, {
      cursor: str(req.query.cursor, 40),
      paging: req.query.page ? pagingFrom(req.query) : undefined,
      category: category && CATEGORIES.has(category) ? category : undefined,
      actor: str(req.query.actor, 254),
      q: str(req.query.q, 100),
    });
    res.json({ success: true, ...result });
  }),
);

router.get(
  "/actors",
  asyncHandler(async (req, res) => {
    res.json({ success: true, actors: await auditActors(req.ws!.ownerId) });
  }),
);

export default router;
