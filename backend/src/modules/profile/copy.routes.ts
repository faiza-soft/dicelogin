import { Router, type Router as ExpressRouter, Request, RequestHandler } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_EDIT, assertProfilesVisible, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { maintenanceGate } from "../system/settings.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { audit, auditProfiles } from "../audit/audit.service.js";
import { bulkEditProfiles, getProfile } from "./profile.service.js";
import { listRevisions, restoreRevision } from "./history.service.js";
import { profileToDto } from "./copy.service.js";
import { assertUnlocked } from "./pin.service.js";
import { emitEvent } from "../automation/webhook.service.js";
import { bulkCreate, cloneProfile, createTemplate, deleteTemplate, listTemplates, renameTemplate } from "./copy.service.js";
import type { CreateProfileDto } from "./profile.types.js";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";

const pid = (req: Request) => String(req.params.id);
// OS, browser and user agent may be left out: each new profile then gets its own
const settings = z.custom<CreateProfileDto>((v) => !!v && typeof v === "object" && !Array.isArray(v), {
  message: "Settings must be an object",
});

// ─── Used inside /api/profiles ───────────────────────────────

const cloneSchema = z.object({
  count: z.number().int().min(1).max(50).default(1),
  withCookies: z.boolean().default(false),
  namePattern: z.string().trim().max(100).optional(),
});

export const cloneHandler: RequestHandler[] = [
  validateBody(cloneSchema),
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    await assertUnlocked(req, req.ws!.ownerId, [pid(req)]);
    const created = await cloneProfile(req.ws!, pid(req), req.body);
    audit(req, "profile.clone", { type: "profile", id: pid(req), name: created[0]?.name ?? "" }, {
      count: created.length,
      withCookies: req.body.withCookies,
    });
    for (const p of created as { id: string; name: string }[]) {
      emitEvent(req.ws!.ownerId, "profile.created", { profileId: p.id, profileName: p.name, by: req.user!.email, copiedFrom: pid(req) });
    }
    res.status(201).json({ success: true, created });
  }),
];

const bulkSchema = z
  .object({
    templateId: z.string().max(40).optional(),
    settings: settings.optional(),
    count: z.number().int().min(1).max(500),
    namePattern: z.string().trim().min(1, "Enter a name pattern").max(100),
    groupId: z.string().max(40).nullable().optional(),
    proxies: z.object({
      mode: z.enum(["none", "base", "saved", "list"]),
      savedProxyIds: z.array(z.string().max(40)).max(5000).optional(),
      list: z.string().max(500_000).optional(),
    }),
  })
  .refine((v) => !!v.templateId !== !!v.settings, { message: "Choose a template or settings" });

export const bulkCreateHandler: RequestHandler[] = [
  validateBody(bulkSchema),
  asyncHandler(async (req, res) => {
    const result = await bulkCreate(req.ws!, req.body);
    audit(req, "profile.create", { type: "profile", name: `${result.created.length} profiles` }, {
      count: result.created.length,
      bulk: true,
      proxies: req.body.proxies.mode,
    });
    for (const p of result.created as { id: string; name: string }[]) {
      emitEvent(req.ws!.ownerId, "profile.created", { profileId: p.id, profileName: p.name, by: req.user!.email });
    }
    res.status(201).json({ success: true, ...result });
  }),
];

// ─── /api/templates ──────────────────────────────────────────

const createTemplateSchema = z
  .object({
    name: z.string().trim().min(1, "Name the template").max(60),
    profileId: z.string().max(40).optional(),
    settings: settings.optional(),
  })
  .refine((v) => !!v.profileId !== !!v.settings, { message: "Choose a profile or settings" });

export const templatesRouter: ExpressRouter = Router();
templatesRouter.use(isAuth, withWorkspace, maintenanceGate);

templatesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, templates: await listTemplates(req.ws!.ownerId) });
  }),
);
templatesRouter.post(
  "/",
  requireRole(...CAN_EDIT),
  validateBody(createTemplateSchema),
  asyncHandler(async (req, res) => {
    if (req.body.profileId) await assertProfilesVisible(req.ws!, [req.body.profileId]);
    const template = await createTemplate(req.ws!, req.body, req.user!.email);
    res.status(201).json({ success: true, template });
  }),
);
templatesRouter.patch(
  "/:id",
  requireRole(...CAN_EDIT),
  validateBody(z.object({ name: z.string().trim().min(1).max(60) })),
  asyncHandler(async (req, res) => {
    res.json({ success: true, template: await renameTemplate(req.ws!.ownerId, pid(req), req.body.name) });
  }),
);
templatesRouter.delete(
  "/:id",
  requireRole(...CAN_EDIT),
  asyncHandler(async (req, res) => {
    await deleteTemplate(req.ws!.ownerId, pid(req));
    res.json({ success: true });
  }),
);

// ─── Bulk edit — /api/profiles/bulk-edit ─────────────────────

const bulkEditSchema = z.object({
  ids: z.array(z.string().max(40)).min(1).max(500),
  remark: z.object({ mode: z.enum(["replace", "append"]), text: z.string().max(2000) }).optional(),
  proxy: z
    .discriminatedUnion("mode", [z.object({ mode: z.literal("none") }), z.object({ mode: z.literal("saved"), savedProxyId: z.string().max(40) })])
    .optional(),
  fingerprint: z
    .object({
      webrtc: z.enum(["protect", "public_only", "default"]),
      timezone: z.enum(["proxy", "system", "custom"]),
      timezoneCustom: z.string().max(64).nullable(),
      location: z.enum(["proxy", "block", "system"]),
      language: z.enum(["proxy", "system", "custom"]),
      customLanguage: z.string().max(20),
    })
    .partial()
    .optional(),
  tabs: z.object({ mode: z.enum(["append", "replace"]), urls: z.array(z.string().max(2000)).max(50) }).optional(),
  clearOnClose: z.enum(["none", "cookies", "cache", "all"]).optional(),
  cloudSync: z.boolean().optional(),
  protection: z.boolean().optional(),
});

export const bulkEditHandler: RequestHandler[] = [
  validateBody(bulkEditSchema),
  asyncHandler(async (req, res) => {
    const { ids, ...edit } = req.body as z.infer<typeof bulkEditSchema>;
    await assertProfilesVisible(req.ws!, ids);
    const result = await bulkEditProfiles(req.ws!.ownerId, ids, edit);
    await auditProfiles(req, "profile.update", ids, { bulk: true, fields: Object.keys(edit) });
    res.json({ success: true, ...result });
  }),
];

// ─── Cookie export / editor happen on the desktop; this records them — /api/profiles/:id/cookies-event ───

export const cookiesEventHandler: RequestHandler[] = [
  validateBody(z.object({ action: z.enum(["export", "edit"]), count: z.number().int().min(0).max(100_000), format: z.string().max(20).optional() })),
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    // the app asks first (an export it may not make is refused here)
    if (req.body.action === "export" && req.ws!.canExport === false) {
      throw new AppError("The team owner hasn't allowed you to export profiles or cookies from this team.", 403, "FORBIDDEN");
    }
    const p = await prisma.profile.findFirst({ where: { id: pid(req), userId: req.ws!.ownerId }, select: { name: true } });
    audit(req, req.body.action === "export" ? "profile.cookies-export" : "profile.cookies-edit", {
      type: "profile",
      id: pid(req),
      name: p?.name || "Untitled profile",
    }, { count: req.body.count, ...(req.body.format ? { format: req.body.format } : {}) });
    res.json({ success: true });
  }),
];

// ─── Settings history — /api/profiles/:id/revisions ──────────

export const revisionsHandler: RequestHandler[] = [
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    res.json({ success: true, revisions: await listRevisions(req.ws!.ownerId, pid(req)) });
  }),
];

export const restoreRevisionHandler: RequestHandler[] = [
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    const profile = await restoreRevision(req.ws!.ownerId, pid(req), String(req.params.rid), req.user!.email);
    audit(req, "profile.update", { type: "profile", id: pid(req), name: profile?.name || "Untitled profile" }, { restoredVersion: true });
    res.json({ success: true, profile });
  }),
];

// ─── Export (for a .dicelogin file the desktop app encrypts) — /api/profiles/export ───

export const exportHandler: RequestHandler[] = [
  validateBody(z.object({ ids: z.array(z.string().max(40)).min(1).max(500), withCookies: z.boolean().default(false) })),
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, req.body.ids);
    await assertUnlocked(req, req.ws!.ownerId, req.body.ids);
    const profiles = [];
    for (const id of req.body.ids as string[]) {
      const p = await getProfile(req.ws!.ownerId, id);
      if (!p) continue;
      const dto = profileToDto(p, { withCookies: req.body.withCookies });
      // groups and saved proxies are this team's — the file carries a plain copy instead
      if (dto.proxy?.setting === "saved" && p.proxy) {
        dto.proxy = { setting: "custom", type: p.proxy.type, host: p.proxy.host ?? undefined, port: p.proxy.port ?? undefined, username: p.proxy.username ?? undefined, password: p.proxy.password ?? undefined };
      }
      profiles.push({ ...dto, groupId: undefined });
    }
    await auditProfiles(req, "profile.export", req.body.ids, { withCookies: req.body.withCookies });
    res.json({ success: true, profiles });
  }),
];
