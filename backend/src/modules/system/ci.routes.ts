import crypto from "crypto";
import { Router, type Router as ExpressRouter, type RequestHandler } from "express";
import prisma from "../../database/prisma.js";
import { validateBody } from "../../middlewares/validate.js";
import AppError from "../../shared/errors/AppError.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { adminAudit } from "../admin/adminAudit.js";
import { uploadDownload } from "./downloads.js";
import { releaseSchema } from "./system.routes.js";

// The release workflow (.github/workflows/release.yml) — /api/ci
// It signs in with RELEASE_TOKEN (Authorization: Bearer …), uploads the installer and the update
// files, then lists the release. Without RELEASE_TOKEN on the server, these routes are off.

const MIN_TOKEN = 32;

const sha = (s: string) => crypto.createHash("sha256").update(s).digest();

export const ciAuth: RequestHandler = (req, _res, next) => {
  const token = process.env.RELEASE_TOKEN?.trim() ?? "";
  if (token.length < MIN_TOKEN) return next(new AppError("Release uploads aren't set up on this server.", 503, "CI_OFF"));
  const given = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? "")?.[1]?.trim() ?? "";
  // equal-length hashes, so the comparison takes the same time whatever was sent
  if (!given || !crypto.timingSafeEqual(sha(given), sha(token))) return next(new AppError("Wrong release token.", 401, "BAD_RELEASE_TOKEN"));
  // shown in Admin → Log as the one who did it
  req.user = { id: "ci", email: "GitHub Actions", role: "SUPER_ADMIN" };
  next();
};

export const ciRouter: ExpressRouter = Router();
ciRouter.use(ciAuth);

ciRouter.put("/downloads/:name", uploadDownload);

/** Lists a release; running it again for the same version updates its notes and adds or replaces links */
ciRouter.post(
  "/releases",
  validateBody(releaseSchema),
  asyncHandler(async (req, res) => {
    const { version, notes, downloadUrl, downloads } = req.body as { version: string; notes: string; downloadUrl: string; downloads: Record<string, string> };
    const exists = await prisma.appRelease.findUnique({ where: { version } });
    const release = exists
      ? await prisma.appRelease.update({ where: { version }, data: { notes, downloadUrl: downloadUrl || exists.downloadUrl, downloads: { ...(exists.downloads as Record<string, string>), ...downloads } } })
      : await prisma.appRelease.create({ data: { version, notes, downloadUrl, downloads, createdBy: req.user!.email } });
    await adminAudit(req, exists ? "release.update" : "release.create", { type: "system", id: release.id, label: version });
    res.status(exists ? 200 : 201).json({ success: true, release });
  }),
);
