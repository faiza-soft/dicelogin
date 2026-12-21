import type { RequestHandler } from "express";
import { z } from "zod";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { assertProfilesVisible } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { isDesktopClient } from "../../shared/utils/authTransport.js";
import { audit } from "../audit/audit.service.js";
import { createQuickProfile, discardQuickProfiles } from "./quick.service.js";

const deviceId = z.string().regex(/^[a-zA-Z0-9-]{8,64}$/, "Unknown device.");
const ids = z.array(z.string().max(40)).max(500);

const desktopOnly: RequestHandler = (req, _res, next) =>
  isDesktopClient(req) ? next() : next(new AppError("Quick profiles open in the DiceLogin app.", 403, "DESKTOP_ONLY"));

/** POST /profiles/quick */
export const quickHandler: RequestHandler[] = [
  desktopOnly,
  validateBody(
    z.object({
      deviceId,
      browserType: z.enum(["chromium", "firefox"]).default("chromium"),
      os: z.enum(["windows", "mac", "linux"]).default("windows"),
      savedProxyId: z.string().max(40).nullable().optional(),
      url: z.url({ protocol: /^https?$/, error: "Use an address starting with https://" }).max(2000).nullable().optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    const profile = await createQuickProfile(req.ws!, req.body.deviceId, req.body);
    audit(req, "profile.create", { type: "profile", id: profile.id, name: profile.name }, { quick: true });
    res.status(201).json({ success: true, profile: { id: profile.id, name: profile.name } });
  }),
];

/** POST /profiles/quick/discard { deviceId, ids } or { deviceId, keep } */
export const quickDiscardHandler: RequestHandler[] = [
  desktopOnly,
  validateBody(z.union([z.object({ deviceId, ids }), z.object({ deviceId, keep: ids })])),
  asyncHandler(async (req, res) => {
    const which = "ids" in req.body ? { ids: req.body.ids } : { keep: req.body.keep };
    res.json({ success: true, ...(await discardQuickProfiles(req.ws!.ownerId, req.body.deviceId, which)) });
  }),
];

/** PUT /profiles/:id/favorite { favorite } — the star is this person's own */
export const favoriteHandler: RequestHandler[] = [
  validateBody(z.object({ favorite: z.boolean() })),
  asyncHandler(async (req, res) => {
    const profileId = String(req.params.id);
    await assertProfilesVisible(req.ws!, [profileId]);
    const key = { userId: req.user!.id, profileId };
    if (req.body.favorite) await prisma.profileFavorite.createMany({ data: [key], skipDuplicates: true });
    else await prisma.profileFavorite.deleteMany({ where: key });
    res.json({ success: true, favorite: req.body.favorite });
  }),
];
