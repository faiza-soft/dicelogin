import { Router, type Router as ExpressRouter, Request } from "express";
import { allow } from "../../middlewares/staff.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { adminAudit } from "./adminAudit.js";
import { pagingFrom } from "../../shared/utils/paging.js";
import { getUser } from "./users.service.js";
import { getWorkspace, listWorkspaces, removeWorkspaceMember } from "./workspaces.service.js";

// Admin → Workspaces: an account with its profiles and team.

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const pid = (req: Request) => String(req.params.id);

const router: ExpressRouter = Router();

router.get(
  "/workspaces",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await listWorkspaces({ q: str(req.query.q, 254), paging: pagingFrom(req.query) })) });
  }),
);

router.get(
  "/workspaces/:id",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await getWorkspace(pid(req))) });
  }),
);

router.delete(
  "/workspaces/:id/members/:memberId",
  allow("SUPER_ADMIN", "ADMIN"),
  asyncHandler(async (req, res) => {
    const owner = await getUser(pid(req));
    const member = await removeWorkspaceMember(owner.id, String(req.params.memberId));
    await adminAudit(req, member.status === "pending" ? "workspace.invite-cancel" : "workspace.member-remove", {
      type: "workspace",
      id: owner.id,
      label: owner.email,
    }, { member: member.email, role: member.role });
    res.json({ success: true });
  }),
);

export default router;
