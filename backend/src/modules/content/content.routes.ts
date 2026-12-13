import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import prisma from "../../database/prisma.js";
import { isAuth } from "../../middlewares/isAuth.js";
import { allow, requireStaff } from "../../middlewares/staff.js";
import { validateBody } from "../../middlewares/validate.js";
import { cloudImages, deleteImage, uploadImage } from "../../shared/storage/cloudinary.js";
import AppError from "../../shared/errors/AppError.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { adminAudit } from "../admin/adminAudit.js";
import { readScreenshot } from "../billing/paymentNetworks.js";
import { getSetting, setSetting } from "../system/settings.js";

// Website content written in the admin area: blog posts, docs, changelog entries and legal pages,
// plus their pictures. The website renders the Markdown itself; a page here replaces the built-in
// file with the same kind + slug (published = shown instead, hidden = neither is shown).

export const KINDS = ["blog", "docs", "changelog", "legal"] as const;
export type Kind = (typeof KINDS)[number];
const isKind = (v: unknown): v is Kind => typeof v === "string" && (KINDS as readonly string[]).includes(v);

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// legal pages live at the site root (/terms), so they can't take a path another page uses
const RESERVED_LEGAL = new Set([
  "about", "account", "admin", "api", "blog", "changelog", "check", "contact", "docs", "download", "features",
  "forgot-password", "images", "login", "pricing", "report-abuse", "signup", "use-cases",
]);

const pid = (req: Request) => String(req.params.id);

/** Kinds whose order staff set by hand (the others go by date or their `order` number) */
const ORDERABLE = ["blog"] as const;
type Orderable = (typeof ORDERABLE)[number];
const orderableKind = (req: Request): Orderable => {
  const kind = String(req.params.kind);
  if (!(ORDERABLE as readonly string[]).includes(kind)) throw new AppError("Only blog posts can be put in order.", 400, "NOT_ORDERABLE");
  return kind as Orderable;
};
const orderFor = async (kind: string) => ((await getSetting("contentOrder")) as Record<string, string[] | undefined>)[kind] ?? [];
const orderSchema = z.object({
  // empty = back to newest first
  slugs: z.array(z.string().regex(SLUG_RE)).max(1000).transform((list) => [...new Set(list)]),
});

const pageSchema = z
  .object({
    kind: z.enum(KINDS),
    slug: z.string().trim().toLowerCase().max(80).regex(SLUG_RE, "Use lowercase letters, numbers and dashes, e.g. my-first-post"),
    title: z.string().trim().min(2, "Give it a title").max(160),
    description: z.string().trim().max(300).default(""),
    body: z.string().max(200_000, "The text is too long (200,000 characters at most)").default(""),
    section: z.string().trim().max(60).default(""),
    cover: z
      .string()
      .trim()
      .max(500)
      .regex(/^(https?:\/\/\S+|\/[\w\-./]+)$/i, "Use a picture link (https://…) or a path like /images/blog.jpg")
      .or(z.literal(""))
      .default(""),
    order: z.coerce.number().int().min(0).max(10_000).default(100),
    date: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-31")
      .or(z.literal(""))
      .default(""),
    status: z.enum(["draft", "published", "hidden"]).default("draft"),
  })
  .refine((p) => p.kind !== "legal" || !RESERVED_LEGAL.has(p.slug), { message: "That address is used by another page.", path: ["slug"] });

const listSelect = {
  id: true,
  kind: true,
  slug: true,
  title: true,
  description: true,
  section: true,
  cover: true,
  order: true,
  date: true,
  status: true,
  updatedBy: true,
  updatedAt: true,
} as const;

// ─── Public — mounted on /api/public ─────────────────────────
export const contentPublicRouter: ExpressRouter = Router();

/** Published pages of one kind (with their Markdown) and the slugs hidden from the website */
contentPublicRouter.get(
  "/content/:kind",
  asyncHandler(async (req, res) => {
    const kind = req.params.kind;
    if (!isKind(kind)) throw new AppError("Not found", 404, "NOT_FOUND");
    const rows = await prisma.contentPage.findMany({
      where: { kind, status: { in: ["published", "hidden"] } },
      select: { ...listSelect, body: true },
      orderBy: { updatedAt: "desc" },
    });
    res.set("Cache-Control", "public, max-age=30");
    res.json({
      success: true,
      pages: rows
        .filter((r) => r.status === "published")
        .map(({ status: _s, updatedBy: _u, id: _i, kind: _k, ...p }) => p),
      hidden: rows.filter((r) => r.status === "hidden").map((r) => r.slug),
      // slugs in the order staff set; posts not in it come first, newest first
      order: await orderFor(kind),
    });
  }),
);

/** An uploaded picture — long cache: a new picture always gets a new id */
contentPublicRouter.get(
  "/media/:id",
  asyncHandler(async (req, res) => {
    const m = await prisma.contentMedia.findUnique({ where: { id: pid(req) }, select: { type: true, bytes: true, cloudUrl: true } });
    if (!m || (!m.bytes && !m.cloudUrl)) throw new AppError("Not found", 404, "NOT_FOUND");
    // on Cloudinary: links already in posts keep working, they're sent on to it
    if (!m.bytes && m.cloudUrl) {
      res.set("Cache-Control", "public, max-age=86400");
      res.redirect(301, m.cloudUrl);
      return;
    }
    res.set({
      "Content-Type": m.type,
      "Cache-Control": "public, max-age=31536000, immutable",
      // shown on the website, another origin than the API
      "Cross-Origin-Resource-Policy": "cross-origin",
      "Content-Security-Policy": "default-src 'none'",
    });
    res.send(Buffer.from(m.bytes!));
  }),
);

// ─── Staff — /api/admin/content ──────────────────────────────
export const adminContentRouter: ExpressRouter = Router();
adminContentRouter.use(isAuth, requireStaff, allow("SUPER_ADMIN", "ADMIN"));

adminContentRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const kind = isKind(req.query.kind) ? req.query.kind : undefined;
    const pages = await prisma.contentPage.findMany({
      where: kind ? { kind } : {},
      select: listSelect,
      orderBy: [{ kind: "asc" }, { updatedAt: "desc" }],
      take: 1000,
    });
    res.json({ success: true, pages });
  }),
);

/** The order staff set for a kind (empty = newest first) */
adminContentRouter.get(
  "/order/:kind",
  asyncHandler(async (req, res) => {
    res.json({ success: true, slugs: await orderFor(orderableKind(req)) });
  }),
);

adminContentRouter.put(
  "/order/:kind",
  validateBody(orderSchema),
  asyncHandler(async (req, res) => {
    const kind = orderableKind(req);
    const slugs = req.body.slugs as string[];
    const current = await getSetting("contentOrder");
    await setSetting("contentOrder", { ...current, [kind]: slugs }, req.user!.email);
    await adminAudit(req, "content.order", { type: "system", label: kind }, { count: slugs.length, reset: slugs.length === 0 });
    res.json({ success: true, slugs });
  }),
);

adminContentRouter.get(
  "/media",
  asyncHandler(async (_req, res) => {
    const media = await prisma.contentMedia.findMany({
      select: { id: true, name: true, type: true, size: true, createdBy: true, createdAt: true, cloudUrl: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    res.json({ success: true, media });
  }),
);

adminContentRouter.post(
  "/media",
  validateBody(
    z.object({
      name: z.string().trim().max(120).default(""),
      data: z.string().min(20).max(4_500_000, "The picture is too big (3 MB at most)."),
    }),
  ),
  asyncHandler(async (req, res) => {
    const img = readScreenshot(req.body.data);
    if (!img) throw new AppError("Upload a PNG, JPEG or WebP picture of 3 MB or less.", 400, "INVALID_IMAGE");
    // on Cloudinary when it's set up (a public picture), else in the database
    const cloud = cloudImages() ? await uploadImage(img.bytes, img.type, "content", "public") : null;
    const m = await prisma.contentMedia.create({
      data: {
        name: req.body.name,
        type: img.type,
        size: img.bytes.length,
        bytes: cloud ? null : new Uint8Array(img.bytes),
        cloudPublicId: cloud?.publicId ?? null,
        cloudUrl: cloud?.url ?? null,
        createdBy: req.user!.email,
      },
      select: { id: true, name: true, type: true, size: true, createdAt: true, cloudUrl: true },
    });
    await adminAudit(req, "content.media.upload", { type: "system", id: m.id, label: m.name || m.id });
    res.status(201).json({ success: true, media: m });
  }),
);

adminContentRouter.delete(
  "/media/:id",
  asyncHandler(async (req, res) => {
    const m = await prisma.contentMedia.delete({ where: { id: pid(req) }, select: { id: true, name: true, cloudPublicId: true } }).catch(() => null);
    if (!m) throw new AppError("Picture not found.", 404, "NOT_FOUND");
    await deleteImage(m.cloudPublicId, "public");
    await adminAudit(req, "content.media.delete", { type: "system", id: m.id, label: m.name || m.id });
    res.json({ success: true });
  }),
);

adminContentRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const page = await prisma.contentPage.findUnique({ where: { id: pid(req) } });
    if (!page) throw new AppError("Page not found.", 404, "NOT_FOUND");
    res.json({ success: true, page });
  }),
);

const taken = async (kind: string, slug: string, exceptId?: string) => {
  const other = await prisma.contentPage.findUnique({ where: { kind_slug: { kind, slug } }, select: { id: true } });
  if (other && other.id !== exceptId) throw new AppError("Another page already uses that address.", 409, "SLUG_TAKEN");
};

adminContentRouter.post(
  "/",
  validateBody(pageSchema),
  asyncHandler(async (req, res) => {
    await taken(req.body.kind, req.body.slug);
    const page = await prisma.contentPage.create({ data: { ...req.body, createdBy: req.user!.email, updatedBy: req.user!.email } });
    await adminAudit(req, "content.create", { type: "system", id: page.id, label: `${page.kind}/${page.slug}` }, { status: page.status });
    res.status(201).json({ success: true, page });
  }),
);

adminContentRouter.put(
  "/:id",
  validateBody(pageSchema),
  asyncHandler(async (req, res) => {
    const before = await prisma.contentPage.findUnique({ where: { id: pid(req) }, select: { id: true, status: true } });
    if (!before) throw new AppError("Page not found.", 404, "NOT_FOUND");
    await taken(req.body.kind, req.body.slug, before.id);
    const page = await prisma.contentPage.update({ where: { id: before.id }, data: { ...req.body, updatedBy: req.user!.email } });
    await adminAudit(req, "content.update", { type: "system", id: page.id, label: `${page.kind}/${page.slug}` }, {
      status: page.status,
      ...(before.status !== page.status ? { from: before.status } : {}),
    });
    res.json({ success: true, page });
  }),
);

adminContentRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const page = await prisma.contentPage.delete({ where: { id: pid(req) }, select: { id: true, kind: true, slug: true } }).catch(() => null);
    if (!page) throw new AppError("Page not found.", 404, "NOT_FOUND");
    await adminAudit(req, "content.delete", { type: "system", id: page.id, label: `${page.kind}/${page.slug}` });
    res.json({ success: true });
  }),
);
