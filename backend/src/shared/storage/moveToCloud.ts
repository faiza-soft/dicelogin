import prisma from "../../database/prisma.js";
import { deleteImage, uploadImage, type CloudImage } from "./cloudinary.js";

// Pictures uploaded before Cloudinary was set up still sit in the database (payment QR codes, payment
// screenshots, website pictures). This moves them over one at a time, in the background, and empties the
// database copy only after the upload worked. Safe to stop and run again: a moved picture has no bytes left.

type Upload = (bytes: Buffer, type: string, folder: string, visibility: "public" | "private") => Promise<CloudImage>;
type Remove = (publicId: string, visibility: "public" | "private") => Promise<void>;

export type StoredCounts = { qrCodes: number; screenshots: number; websitePictures: number };

export const storedImageCounts = async (): Promise<StoredCounts> => {
  const [qrCodes, screenshots, websitePictures] = await Promise.all([
    prisma.paymentMethod.count({ where: { qrImage: { not: null } } }),
    prisma.paymentSubmission.count({ where: { screenshot: { not: null } } }),
    prisma.contentMedia.count({ where: { bytes: { not: null } } }),
  ]);
  return { qrCodes, screenshots, websitePictures };
};

export type MoveResult = { moved: number; failed: number; lastError: string };

/**
 * Move everything still in the database. Each row: upload, then empty its bytes only if they are still
 * the same row (`bytes not null`); if someone changed it meanwhile, the upload is removed again.
 */
export const moveImages = async (upload: Upload = uploadImage, remove: Remove = (id, v) => deleteImage(id, v), onProgress?: (r: MoveResult) => void) => {
  const r: MoveResult = { moved: 0, failed: 0, lastError: "" };
  const tried = new Set<string>();
  // a picture that failed isn't tried again in this run (a moved one has no bytes left, so it's skipped anyway)
  const step = async (key: string, fn: () => Promise<boolean>) => {
    try {
      if (await fn()) r.moved++;
    } catch (err) {
      tried.add(key);
      r.failed++;
      r.lastError = (err instanceof Error ? err.message : String(err)).slice(0, 300);
    }
    onProgress?.({ ...r });
  };
  const notTried = (prefix: string) => [...tried].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));

  // payment QR codes (public)
  for (;;) {
    const m = await prisma.paymentMethod.findFirst({ where: { qrImage: { not: null }, id: { notIn: notTried("qr:") } }, select: { id: true, qrImage: true, qrImageType: true } });
    if (!m) break;
    await step(`qr:${m.id}`, async () => {
      const up = await upload(Buffer.from(m.qrImage!), m.qrImageType ?? "image/png", "payment-qr", "public");
      const done = await prisma.paymentMethod.updateMany({ where: { id: m.id, qrImage: { not: null } }, data: { qrImage: null, qrUrl: up.url, qrPublicId: up.publicId } });
      if (!done.count) await remove(up.publicId, "public");
      return done.count > 0;
    });
  }

  // payment screenshots (private: only this server can fetch them)
  for (;;) {
    const p = await prisma.paymentSubmission.findFirst({ where: { screenshot: { not: null }, id: { notIn: notTried("shot:") } }, select: { id: true, screenshot: true, screenshotType: true } });
    if (!p) break;
    await step(`shot:${p.id}`, async () => {
      const up = await upload(Buffer.from(p.screenshot!), p.screenshotType, "payment-screenshots", "private");
      const done = await prisma.paymentSubmission.updateMany({ where: { id: p.id, screenshot: { not: null } }, data: { screenshot: null, screenshotPublicId: up.publicId } });
      if (!done.count) await remove(up.publicId, "private");
      return done.count > 0;
    });
  }

  // website pictures (public; their old /media/:id links keep working, sent on to Cloudinary)
  for (;;) {
    const c = await prisma.contentMedia.findFirst({ where: { bytes: { not: null }, id: { notIn: notTried("media:") } }, select: { id: true, bytes: true, type: true } });
    if (!c) break;
    await step(`media:${c.id}`, async () => {
      const up = await upload(Buffer.from(c.bytes!), c.type, "website", "public");
      const done = await prisma.contentMedia.updateMany({ where: { id: c.id, bytes: { not: null } }, data: { bytes: null, cloudPublicId: up.publicId, cloudUrl: up.url } });
      if (!done.count) await remove(up.publicId, "public");
      return done.count > 0;
    });
  }
  return r;
};

// ─── One move at a time, in the background (Admin → System) ──

export type MoveJob = MoveResult & { running: boolean; startedAt: string | null; finishedAt: string | null; startedBy: string };
const job: MoveJob = { running: false, moved: 0, failed: 0, lastError: "", startedAt: null, finishedAt: null, startedBy: "" };

export const moveJob = (): MoveJob => ({ ...job });

/** Start moving; false when it's already running. `upload` is only swapped in tests. */
export const startMove = (by: string, upload?: Upload, remove?: Remove) => {
  if (job.running) return null;
  Object.assign(job, { running: true, moved: 0, failed: 0, lastError: "", startedAt: new Date().toISOString(), finishedAt: null, startedBy: by });
  const run = moveImages(upload, remove, (r) => Object.assign(job, r))
    .then((r) => Object.assign(job, r))
    .catch((err) => Object.assign(job, { lastError: (err as Error).message }))
    .finally(() => Object.assign(job, { running: false, finishedAt: new Date().toISOString() }));
  return run;
};

