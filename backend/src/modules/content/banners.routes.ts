import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import prisma from "../../database/prisma.js";
import { isAuth } from "../../middlewares/isAuth.js";
import { allow, requireStaff } from "../../middlewares/staff.js";
import { validateBody } from "../../middlewares/validate.js";
import AppError from "../../shared/errors/AppError.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { adminAudit } from "../admin/adminAudit.js";

// Offer banners on the website (Admin → Offer banners): a picture that links somewhere, shown on the
// pages staff pick from a start time until an end time. The website asks for the live ones.

export const BANNER_PLACEMENTS = ["home", "pricing"] as const;

const pid = (req: Request) => String(req.params.id);

/** A website path (/signup, /images/x.jpg) or a full https link; http only off production (local pictures) */
const webLink = (what: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${what}.`)
    .max(600)
    .refine((v) => {
      if (v.startsWith("/")) return !v.startsWith("//") && !v.includes("\\");
      try {
        const u = new URL(v);
        return u.protocol === "https:" || (u.protocol === "http:" && process.env.NODE_ENV !== "production");
      } catch {
        return false;
      }
    }, `The ${what} must be a website path (starting with /) or an https:// link.`);

// the fields without defaults: a change (PATCH) must only touch what it sends — zod's .partial() keeps defaults
const fields = {
  title: z.string().trim().min(2, "Give it a name.").max(120),
  imageUrl: webLink("picture"),
  mobileImageUrl: webLink("phone picture").or(z.literal("")),
  alt: z.string().trim().min(3, "Say what the picture shows.").max(300),
  linkUrl: webLink("link"),
  placements: z.array(z.enum(BANNER_PLACEMENTS)).min(1, "Pick at least one page.").max(BANNER_PLACEMENTS.length),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullable(),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000),
};
const bannerSchema = z
  .object({
    ...fields,
    mobileImageUrl: fields.mobileImageUrl.default(""),
    linkUrl: fields.linkUrl.default("/signup"),
    endsAt: fields.endsAt.default(null),
    active: fields.active.default(true),
    sortOrder: fields.sortOrder.default(0),
  })
  .strict();
const bannerPatch = z.object(fields).partial().strict();

const checkDates = (startsAt: Date, endsAt: Date | null) => {
  if (endsAt && endsAt <= startsAt) throw new AppError("The end must be after the start.", 400, "INVALID_DATES");
};

const live = (now: Date) => ({ active: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] });

// ─── Website — /api/public/banners ───────────────────────────
export const bannersPublicRouter: ExpressRouter = Router();

/** The banners showing now, first first; `?page=home` for one page */
bannersPublicRouter.get(
  "/banners",
  asyncHandler(async (req, res) => {
    const page = typeof req.query.page === "string" ? req.query.page : "";
    if (page && !(BANNER_PLACEMENTS as readonly string[]).includes(page)) throw new AppError("Unknown page", 400, "INVALID_PAGE");
    const rows = await prisma.offerBanner.findMany({
      where: { ...live(new Date()), ...(page ? { placements: { has: page } } : {}) },
      select: { id: true, imageUrl: true, mobileImageUrl: true, alt: true, linkUrl: true, placements: true, endsAt: true },
      orderBy: [{ sortOrder: "asc" }, { startsAt: "desc" }],
    });
    res.set("Cache-Control", "public, max-age=60");
    res.json({ success: true, banners: rows });
  }),
);

// ─── Staff — /api/admin/banners (super admins and admins) ────
export const adminBannersRouter: ExpressRouter = Router();
adminBannersRouter.use(isAuth, requireStaff, allow("SUPER_ADMIN", "ADMIN"));

adminBannersRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const banners = await prisma.offerBanner.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { startsAt: "desc" }] });
    res.json({ success: true, banners, placements: BANNER_PLACEMENTS });
  }),
);

adminBannersRouter.post(
  "/",
  validateBody(bannerSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof bannerSchema>;
    checkDates(body.startsAt, body.endsAt);
    const banner = await prisma.offerBanner.create({ data: { ...body, createdBy: req.user!.email, updatedBy: req.user!.email } });
    await adminAudit(req, "banner.create", { type: "system", id: banner.id, label: banner.title }, {
      pages: banner.placements.join(", "),
      from: banner.startsAt.toISOString(),
      until: banner.endsAt?.toISOString() ?? "no end",
    });
    res.status(201).json({ success: true, banner });
  }),
);

adminBannersRouter.patch(
  "/:id",
  validateBody(bannerPatch),
  asyncHandler(async (req, res) => {
    const before = await prisma.offerBanner.findUnique({ where: { id: pid(req) } });
    if (!before) throw new AppError("Banner not found", 404, "NOT_FOUND");
    const body = req.body as z.infer<typeof bannerPatch>;
    checkDates(body.startsAt ?? before.startsAt, body.endsAt === undefined ? before.endsAt : body.endsAt);
    const banner = await prisma.offerBanner.update({ where: { id: before.id }, data: { ...body, updatedBy: req.user!.email } });
    // what changed, in words the admin log can show
    const changed = (Object.keys(body) as (keyof typeof body)[]).filter((k) => {
      const a = before[k as keyof typeof before];
      const b = banner[k as keyof typeof banner];
      return JSON.stringify(a instanceof Date ? a.toISOString() : a) !== JSON.stringify(b instanceof Date ? b.toISOString() : b);
    });
    await adminAudit(req, "banner.update", { type: "system", id: banner.id, label: banner.title }, {
      changed,
      ...(body.active !== undefined && body.active !== before.active ? { to: banner.active ? "on" : "off" } : {}),
    });
    res.json({ success: true, banner });
  }),
);

adminBannersRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const banner = await prisma.offerBanner.findUnique({ where: { id: pid(req) } });
    if (!banner) throw new AppError("Banner not found", 404, "NOT_FOUND");
    await prisma.offerBanner.delete({ where: { id: banner.id } });
    await adminAudit(req, "banner.delete", { type: "system", id: banner.id, label: banner.title });
    res.json({ success: true });
  }),
);
