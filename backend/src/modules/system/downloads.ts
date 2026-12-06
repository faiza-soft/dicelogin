import fs from "fs";
import path from "path";
import { pipeline } from "stream/promises";
import express, { Router, type Router as ExpressRouter, Request } from "express";
import { isAuth } from "../../middlewares/isAuth.js";
import { allow, requireStaff } from "../../middlewares/staff.js";
import AppError from "../../shared/errors/AppError.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { localRoot } from "../../shared/storage/storage.js";
import { adminAudit } from "../admin/adminAudit.js";

// Desktop installers and their update files, kept in the API's storage volume (storage/downloads)
// and served at /api/downloads/<file>. Staff upload them in Admin → Releases; the desktop app built
// with DICELOGIN_UPDATE_URL=https://api.<domain>/api/downloads/ updates from here (latest.yml & co).

const MAX_BYTES = 800 * 1024 * 1024;
// DiceLogin-Setup-0.1.0.exe, latest.yml, DiceLogin-0.1.0-arm64.dmg, ….blockmap
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,150}$/;

export const downloadsDir = () => path.join(localRoot(), "downloads");

const fileName = (req: Request) => {
  const name = String(req.params.name ?? "");
  if (!NAME_RE.test(name) || name.includes("..")) throw new AppError("Use a file name with letters, numbers, dots and dashes.", 400, "BAD_FILE_NAME");
  return name;
};

// ─── Public — /api/downloads (before the global rate limit: the updater asks for many ranges) ───
export const downloadsRouter: ExpressRouter = Router();
downloadsRouter.use(
  express.static(downloadsDir(), {
    index: false,
    dotfiles: "deny",
    setHeaders: (res, file) => {
      // the update manifests must be fresh; the versioned files never change
      res.setHeader("Cache-Control", /\.ya?ml$/i.test(file) ? "no-cache" : "public, max-age=86400");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    },
  }),
);
downloadsRouter.use((_req, _res, next) => next(new AppError("File not found.", 404, "NOT_FOUND")));

// ─── Staff — /api/admin/downloads ───────────────────────────
export const adminDownloadsRouter: ExpressRouter = Router();
adminDownloadsRouter.use(isAuth, requireStaff, allow("SUPER_ADMIN", "ADMIN"));

adminDownloadsRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const dir = downloadsDir();
    const names = fs.existsSync(dir) ? await fs.promises.readdir(dir) : [];
    const files = await Promise.all(
      names
        .filter((n) => NAME_RE.test(n))
        .map(async (name) => {
          const st = await fs.promises.stat(path.join(dir, name));
          return { name, size: st.size, updatedAt: st.mtime.toISOString() };
        }),
    );
    res.json({ success: true, files: files.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) });
  }),
);

/** PUT /:name — the file is the request body (application/octet-stream); it replaces a file with the same name.
 *  Used by Admin → Releases and by the release workflow (/api/ci/downloads). */
export const uploadDownload = asyncHandler(async (req, res) => {
  const name = fileName(req);
  const size = Number(req.headers["content-length"] ?? 0);
  if (size > MAX_BYTES) throw new AppError("The file is too big (800 MB at most).", 413, "FILE_TOO_BIG");
  const dir = downloadsDir();
  await fs.promises.mkdir(dir, { recursive: true });
  // write next to it, then swap in: a half-uploaded file is never served
  const tmp = path.join(dir, `.${name}.${process.pid}.${Date.now()}.part`);
  let written = 0;
  req.setTimeout(30 * 60 * 1000);
  try {
    await pipeline(
      req,
      async function* (source: AsyncIterable<Buffer>) {
        for await (const chunk of source) {
          written += chunk.length;
          if (written > MAX_BYTES) throw new AppError("The file is too big (800 MB at most).", 413, "FILE_TOO_BIG");
          yield chunk;
        }
      },
      fs.createWriteStream(tmp),
    );
    if (written === 0) throw new AppError("The file is empty.", 400, "EMPTY_FILE");
    await fs.promises.rename(tmp, path.join(dir, name));
  } catch (err) {
    await fs.promises.rm(tmp, { force: true });
    throw err;
  }
  await adminAudit(req, "download.upload", { type: "system", label: name }, { bytes: written });
  res.status(201).json({ success: true, file: { name, size: written } });
});
adminDownloadsRouter.put("/:name", uploadDownload);

adminDownloadsRouter.delete(
  "/:name",
  asyncHandler(async (req, res) => {
    const name = fileName(req);
    const file = path.join(downloadsDir(), name);
    if (!fs.existsSync(file)) throw new AppError("File not found.", 404, "NOT_FOUND");
    await fs.promises.rm(file);
    await adminAudit(req, "download.delete", { type: "system", label: name });
    res.json({ success: true });
  }),
);
