import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { allow } from "../../middlewares/staff.js";
import { validateBody } from "../../middlewares/validate.js";
import { patchSchema } from "../../shared/utils/patchSchema.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { pagingFrom } from "../../shared/utils/paging.js";
import { adminAudit } from "./adminAudit.js";
import {
  audienceCount,
  campaignDailyLimit,
  createCampaign,
  deleteCampaign,
  getCampaign,
  listCampaigns,
  listEmailLog,
  previewHtml,
  sendDirect,
  sendTest,
  startCampaign,
  unsubscribe,
  updateCampaign,
  type Audience,
} from "./emails.service.js";

// Emails to customers — /api/admin/emails…, /api/admin/email-log, /api/admin/users/:id/email.
// Campaigns: super admins and admins. A letter to one customer: support too. The unsubscribe link is public.

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const pid = (req: Request) => String(req.params.id);
const me = (req: Request) => ({ id: req.user!.id, email: req.user!.email });

const audienceSchema = z
  .object({
    plans: z.array(z.string().max(60)).max(50).optional(),
    verified: z.boolean().optional(),
    activeDays: z.number().int().min(1).max(3650).optional(),
    userIds: z.array(z.string().max(40)).max(5000).optional(),
  })
  .strict();
const kindSchema = z.enum(["news", "service"]);
const campaignSchema = z.object({
  subject: z.string().trim().min(3, "Write a subject").max(150),
  body: z.string().trim().min(10, "Write the email").max(20_000),
  audience: audienceSchema.default({}),
  kind: kindSchema.default("news"),
});

const router: ExpressRouter = Router();
const CAMPAIGNS = allow("SUPER_ADMIN", "ADMIN");

router.get(
  "/emails",
  CAMPAIGNS,
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await listCampaigns({ status: str(req.query.status, 20), q: str(req.query.q, 200), paging: pagingFrom(req.query) })) });
  }),
);
// how many would get it (the editor asks while you pick)
router.post(
  "/emails/audience-count",
  CAMPAIGNS,
  validateBody(z.object({ audience: audienceSchema, kind: kindSchema })),
  asyncHandler(async (req, res) => {
    res.json({ success: true, count: await audienceCount(req.body.audience as Audience, req.body.kind), dailyLimit: campaignDailyLimit() });
  }),
);
router.post(
  "/emails/preview",
  CAMPAIGNS,
  validateBody(z.object({ subject: z.string().max(150), body: z.string().max(20_000), kind: kindSchema })),
  asyncHandler(async (req, res) => {
    res.json({ success: true, html: previewHtml(req.body.subject, req.body.body, req.body.kind, "jane.doe@example.com") });
  }),
);
router.post(
  "/emails",
  CAMPAIGNS,
  validateBody(campaignSchema),
  asyncHandler(async (req, res) => {
    const campaign = await createCampaign(me(req), req.body);
    await adminAudit(req, "email.create", { type: "system", id: campaign.id, label: campaign.subject });
    res.status(201).json({ success: true, campaign });
  }),
);
router.get(
  "/emails/:id",
  CAMPAIGNS,
  asyncHandler(async (req, res) => {
    res.json({ success: true, campaign: await getCampaign(pid(req)) });
  }),
);
router.patch(
  "/emails/:id",
  CAMPAIGNS,
  validateBody(patchSchema(campaignSchema)),
  asyncHandler(async (req, res) => {
    const campaign = await updateCampaign(pid(req), req.body);
    res.json({ success: true, campaign });
  }),
);
router.delete(
  "/emails/:id",
  CAMPAIGNS,
  asyncHandler(async (req, res) => {
    const campaign = await deleteCampaign(pid(req));
    await adminAudit(req, "email.delete", { type: "system", id: campaign.id, label: campaign.subject });
    res.json({ success: true });
  }),
);
router.post(
  "/emails/:id/test",
  CAMPAIGNS,
  asyncHandler(async (req, res) => {
    await sendTest(pid(req), req.user!.email);
    res.json({ success: true, to: req.user!.email });
  }),
);
router.post(
  "/emails/:id/send",
  CAMPAIGNS,
  asyncHandler(async (req, res) => {
    const { campaign } = await startCampaign(pid(req));
    await adminAudit(req, "email.send", { type: "system", id: campaign.id, label: campaign.subject }, { total: campaign.total, kind: campaign.kind });
    res.json({ success: true, campaign });
  }),
);

router.get(
  "/email-log",
  allow("SUPER_ADMIN", "ADMIN", "SUPPORT"),
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      ...(await listEmailLog({
        q: str(req.query.q, 200),
        type: str(req.query.type, 20),
        status: str(req.query.status, 20),
        campaignId: str(req.query.campaign, 40),
        userId: str(req.query.user, 40),
        paging: pagingFrom(req.query),
      })),
    });
  }),
);

router.post(
  "/users/:id/email",
  allow("SUPER_ADMIN", "ADMIN", "SUPPORT"),
  validateBody(z.object({ subject: z.string().trim().min(3, "Write a subject").max(150), body: z.string().trim().min(2, "Write the email").max(20_000) })),
  asyncHandler(async (req, res) => {
    const user = await sendDirect(me(req), pid(req), req.body.subject, req.body.body);
    await adminAudit(req, "user.send-email", { type: "user", id: user.id, label: user.email }, { subject: req.body.subject });
    res.json({ success: true });
  }),
);

export default router;

// ─── Public — /api/public/unsubscribe ────────────────────────
export const emailsPublicRouter: ExpressRouter = Router();
emailsPublicRouter.post(
  "/unsubscribe",
  validateBody(z.object({ u: z.string().min(1).max(40), t: z.string().min(1).max(64), optOut: z.boolean().default(true) })),
  asyncHandler(async (req, res) => {
    await unsubscribe(req.body.u, req.body.t, req.body.optOut);
    res.json({ success: true, optOut: req.body.optOut });
  }),
);
