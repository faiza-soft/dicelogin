import { pagingFrom } from "../../shared/utils/paging.js";
import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { allow, requireStaff } from "../../middlewares/staff.js";
import { validateBody } from "../../middlewares/validate.js";
import { patchSchema } from "../../shared/utils/patchSchema.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { adminAudit } from "../admin/adminAudit.js";
import { alertStaff } from "../system/staffAlerts.js";
import {
  CATEGORIES,
  createSavedReply,
  createTicket,
  customerClose,
  deleteSavedReply,
  customerReply,
  getMyTicket,
  getTicket,
  listMyTickets,
  listSavedReplies,
  listTickets,
  staffReply,
  ticketStaff,
  updateSavedReply,
  updateTicket,
} from "./support.service.js";

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const pid = (req: Request) => String(req.params.id);
const me = (req: Request) => ({ id: req.user!.id, email: req.user!.email });

const body = z.string().trim().min(2, "Write a message").max(10_000);
const newSchema = z.object({
  subject: z.string().trim().min(3, "Add a short subject").max(150),
  category: z.enum(CATEGORIES).default("other"),
  body,
});

// ─── Customer — /api/support ─────────────────────────────────
export const supportRouter: ExpressRouter = Router();
supportRouter.use(isAuth);

supportRouter.get(
  "/tickets",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await listMyTickets(req.user!.id, pagingFrom(req.query))) });
  }),
);
supportRouter.post(
  "/tickets",
  validateBody(newSchema),
  asyncHandler(async (req, res) => {
    const ticket = await createTicket(me(req), req.body);
    alertStaff(
      `New ticket: ${ticket.subject}`,
      "A customer opened a support ticket",
      `${req.user!.email} wrote about "${ticket.subject}".`,
      [`Category: ${req.body.category}`, req.body.body.slice(0, 300)],
      { path: `/admin/tickets/${ticket.id}`, label: "Open the ticket" },
    );
    res.status(201).json({ success: true, ticket });
  }),
);
supportRouter.get(
  "/tickets/:id",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ticket: await getMyTicket(req.user!.id, pid(req)) });
  }),
);
supportRouter.post(
  "/tickets/:id/reply",
  validateBody(z.object({ body })),
  asyncHandler(async (req, res) => {
    await customerReply(me(req), pid(req), req.body.body);
    alertStaff(
      "A customer replied to a ticket",
      "New reply on a support ticket",
      `${req.user!.email} replied.`,
      [req.body.body.slice(0, 300)],
      { path: `/admin/tickets/${pid(req)}`, label: "Open the ticket" },
    );
    res.json({ success: true });
  }),
);
supportRouter.post(
  "/tickets/:id/close",
  asyncHandler(async (req, res) => {
    await customerClose(req.user!.id, pid(req));
    res.json({ success: true });
  }),
);

// ─── Staff — /api/admin/tickets ──────────────────────────────
export const adminTicketsRouter: ExpressRouter = Router();
adminTicketsRouter.use(isAuth, requireStaff, allow("SUPER_ADMIN", "ADMIN", "SUPPORT"));

adminTicketsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      ...(await listTickets({
        status: str(req.query.status, 20),
        // ?assigned=me | none (?mine=1 is the old spelling of "me")
        mine: req.query.assigned === "me" || req.query.mine === "1" ? req.user!.id : undefined,
        unassigned: req.query.assigned === "none",
        q: str(req.query.q, 200),
        paging: pagingFrom(req.query),
      })),
    });
  }),
);
// These come before "/:id" so the words are not read as a ticket id.
adminTicketsRouter.get(
  "/staff",
  asyncHandler(async (_req, res) => {
    res.json({ success: true, staff: await ticketStaff() });
  }),
);

const staffOf = (req: Request) => ({ id: req.user!.id, email: req.user!.email, role: String(req.user!.role) });
const replySchema = z.object({
  title: z.string().trim().min(2, "Give it a short name").max(80),
  body: z.string().trim().min(2, "Write the reply").max(10_000),
  shared: z.boolean().default(true),
});
adminTicketsRouter.get(
  "/saved-replies",
  asyncHandler(async (req, res) => {
    res.json({ success: true, replies: await listSavedReplies(staffOf(req)) });
  }),
);
adminTicketsRouter.post(
  "/saved-replies",
  validateBody(replySchema),
  asyncHandler(async (req, res) => {
    const reply = await createSavedReply(staffOf(req), req.body);
    await adminAudit(req, "saved-reply.create", { type: "system", id: reply.id, label: reply.title }, {});
    res.status(201).json({ success: true, reply });
  }),
);
adminTicketsRouter.patch(
  "/saved-replies/:id",
  validateBody(patchSchema(replySchema)),
  asyncHandler(async (req, res) => {
    const reply = await updateSavedReply(staffOf(req), pid(req), req.body);
    await adminAudit(req, "saved-reply.update", { type: "system", id: reply.id, label: reply.title }, {});
    res.json({ success: true, reply });
  }),
);
adminTicketsRouter.delete(
  "/saved-replies/:id",
  asyncHandler(async (req, res) => {
    const reply = await deleteSavedReply(staffOf(req), pid(req));
    await adminAudit(req, "saved-reply.delete", { type: "system", id: reply.id, label: reply.title }, {});
    res.json({ success: true });
  }),
);

adminTicketsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ticket: await getTicket(pid(req)) });
  }),
);
adminTicketsRouter.post(
  "/:id/reply",
  validateBody(z.object({ body, internal: z.boolean().default(false) })),
  asyncHandler(async (req, res) => {
    await staffReply(me(req), pid(req), req.body.body, req.body.internal);
    res.json({ success: true });
  }),
);
adminTicketsRouter.patch(
  "/:id",
  validateBody(
    z
      .object({
        status: z.enum(["open", "pending", "closed"]),
        priority: z.enum(["normal", "high"]),
        assignedToId: z.string().max(40).nullable(),
      })
      .partial(),
  ),
  asyncHandler(async (req, res) => {
    const ticket = await updateTicket(pid(req), req.body);
    await adminAudit(req, "ticket.update", { type: "user", id: null, label: `#${ticket.number} ${ticket.user.email}` }, req.body);
    res.json({ success: true, ticket });
  }),
);
