import type { RequestHandler } from "express";
import { z } from "zod";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { assertProfilesVisible } from "../../middlewares/workspace.js";
import { audit, profileName } from "../audit/audit.service.js";
import { setProfilePin, unlockProfile } from "./pin.service.js";

const id = (p: unknown) => String(p);

export const pinHandler: RequestHandler[] = [
  validateBody(z.object({ pin: z.string().max(20).nullable(), currentPin: z.string().max(20).optional() })),
  asyncHandler(async (req, res) => {
    const profileId = id(req.params.id);
    await assertProfilesVisible(req.ws!, [profileId]);
    const result = await setProfilePin(req.ws!, profileId, req.body.pin, req.body.currentPin);
    audit(req, result.hasPin ? "profile.pin_set" : "profile.pin_removed", {
      type: "profile",
      id: profileId,
      name: await profileName(req.ws!.ownerId, profileId),
    });
    res.json({ success: true, ...result });
  }),
];

export const unlockPinHandler: RequestHandler[] = [
  validateBody(z.object({ pin: z.string().max(20) })),
  asyncHandler(async (req, res) => {
    const profileId = id(req.params.id);
    await assertProfilesVisible(req.ws!, [profileId]);
    res.json({ success: true, ...(await unlockProfile(req.ws!, req.user!.id, profileId, req.body.pin)) });
  }),
];
