import fs from "fs";
import path from "path";
import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_EDIT, CAN_MANAGE, assertProfilesVisible, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { assertUnlocked } from "../profile/pin.service.js";
import { validateBody } from "../../middlewares/validate.js";
import AppError from "../../shared/errors/AppError.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { isDesktopClient } from "../../shared/utils/authTransport.js";
import { localPath, verifyBlobToken } from "../../shared/storage/storage.js";
import { audit } from "../audit/audit.service.js";
import {
  beginSnapshot,
  commitSnapshot,
  deleteSnapshot,
  latestSnapshot,
  listSnapshots,
  restoreSnapshot,
  snapshotDownload,
  syncUsage,
  workspaceKey,
} from "./sync.service.js";
import prisma from "../../database/prisma.js";

const pid = (req: Request) => String(req.params.id);
const sid = (req: Request) => String(req.params.sid);
const me = (req: Request) => ({ id: req.user!.id, email: req.user!.email });
const MAX_UPLOAD = 1024 * 1024 * 1024;

// ─── Signed blob URLs for the local driver — /api/sync/blob/:token (no session; the token is the permission) ───

export const blobRouter: ExpressRouter = Router();

blobRouter.put(
  "/:token",
  asyncHandler(async (req, res) => {
    const key = verifyBlobToken(String(req.params.token), "PUT");
    if (!key) throw new AppError("This upload link has expired.", 403, "BAD_TOKEN");
    const file = localPath(key);
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.part`;
    let bytes = 0;
    await new Promise<void>((resolve, reject) => {
      const outStream = fs.createWriteStream(tmp);
      req.on("data", (c: Buffer) => {
        bytes += c.length;
        if (bytes > MAX_UPLOAD) req.destroy(new Error("Too large"));
      });
      req.on("error", reject);
      outStream.on("error", reject);
      outStream.on("finish", () => resolve());
      req.pipe(outStream);
    }).catch(async (err) => {
      await fs.promises.rm(tmp, { force: true });
      throw err;
    });
    await fs.promises.rename(tmp, file);
    res.status(200).json({ success: true, bytes });
  }),
);

blobRouter.get(
  "/:token",
  asyncHandler(async (req, res) => {
    const key = verifyBlobToken(String(req.params.token), "GET");
    if (!key) throw new AppError("This download link has expired.", 403, "BAD_TOKEN");
    const file = localPath(key);
    const stat = await fs.promises.stat(file).catch(() => null);
    if (!stat) throw new AppError("Not found", 404, "NOT_FOUND");
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Length", String(stat.size));
    fs.createReadStream(file).pipe(res);
  }),
);

// ─── /api/sync ───────────────────────────────────────────────

const beginSchema = z.object({
  sizeBytes: z.number().int().min(1).max(MAX_UPLOAD),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  engine: z.enum(["chromium", "firefox"]),
  kind: z.enum(["auto", "manual"]).default("auto"),
  deviceName: z.string().trim().max(80).default(""),
  note: z.string().trim().max(200).optional(),
});

export const syncRouter: ExpressRouter = Router();
syncRouter.use(isAuth, withWorkspace);

// The data key only goes to the desktop app (it encrypts and decrypts on the computer)
syncRouter.get(
  "/key",
  asyncHandler(async (req, res) => {
    if (!isDesktopClient(req)) throw new AppError("Only the DiceLogin app can use cloud sync.", 403, "DESKTOP_ONLY");
    res.json({ success: true, ownerId: req.ws!.ownerId, key: await workspaceKey(req.ws!.ownerId) });
  }),
);

syncRouter.get(
  "/usage",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await syncUsage(req.ws!.ownerId)) });
  }),
);

syncRouter.get(
  "/profiles/:id/snapshots",
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    res.json({ success: true, snapshots: await listSnapshots(req.ws!.ownerId, pid(req)) });
  }),
);

syncRouter.get(
  "/profiles/:id/snapshots/latest",
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    await assertUnlocked(req, req.ws!.ownerId, [pid(req)]);
    res.json({ success: true, ...(await latestSnapshot(req.ws!.ownerId, pid(req))) });
  }),
);

// Anyone who can open the profile saves its data back when they close it
syncRouter.post(
  "/profiles/:id/snapshots",
  validateBody(beginSchema),
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    if (req.body.kind === "manual" && !CAN_EDIT.includes(req.ws!.role)) {
      throw new AppError("You don't have permission to make backups in this team.", 403, "FORBIDDEN");
    }
    res.status(201).json({ success: true, ...(await beginSnapshot(req.ws!.ownerId, me(req), pid(req), req.body)) });
  }),
);

syncRouter.post(
  "/profiles/:id/snapshots/:sid/commit",
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    const snapshot = await commitSnapshot(req.ws!.ownerId, pid(req), sid(req));
    if (snapshot.kind === "manual") {
      const p = await prisma.profile.findUnique({ where: { id: pid(req) }, select: { name: true } });
      audit(req, "profile.backup", { type: "profile", id: pid(req), name: p?.name || "Untitled profile" }, { sizeBytes: snapshot.sizeBytes });
    }
    res.json({ success: true, snapshot });
  }),
);

syncRouter.get(
  "/profiles/:id/snapshots/:sid/download",
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    res.json({ success: true, ...(await snapshotDownload(req.ws!.ownerId, pid(req), sid(req))) });
  }),
);

syncRouter.post(
  "/profiles/:id/snapshots/:sid/restore",
  requireRole(...CAN_EDIT),
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    const snapshot = await restoreSnapshot(req.ws!.ownerId, me(req), pid(req), sid(req));
    const p = await prisma.profile.findUnique({ where: { id: pid(req) }, select: { name: true } });
    audit(req, "profile.restore-backup", { type: "profile", id: pid(req), name: p?.name || "Untitled profile" }, { from: snapshot.note });
    res.json({ success: true, snapshot });
  }),
);

syncRouter.delete(
  "/profiles/:id/snapshots/:sid",
  requireRole(...CAN_MANAGE),
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    await deleteSnapshot(req.ws!.ownerId, pid(req), sid(req));
    res.json({ success: true });
  }),
);
