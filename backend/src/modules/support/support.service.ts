import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";

// Support tickets. Status: open = waiting for DiceLogin, pending = waiting for the customer, closed.
// Internal notes are staff-only and never leave the admin API.

export const CATEGORIES = ["account", "billing", "technical", "other"] as const;
const MAX_OPEN = 10;

const ticketSummary = {
  id: true,
  number: true,
  subject: true,
  category: true,
  status: true,
  priority: true,
  lastMessageAt: true,
  createdAt: true,
} as const;

// ─── Customer ────────────────────────────────────────────────

export const listMyTickets = async (userId: string, paging: Paging) => {
  const [items, total] = await Promise.all([
    prisma.supportTicket.findMany({ where: { userId }, select: ticketSummary, orderBy: [{ lastMessageAt: "desc" }, { id: "desc" }], ...pageArgs(paging) }),
    prisma.supportTicket.count({ where: { userId } }),
  ]);
  return paged(items, total, paging);
};

export const createTicket = async (user: { id: string; email: string }, input: { subject: string; category: string; body: string }) => {
  const open = await prisma.supportTicket.count({ where: { userId: user.id, status: { not: "closed" } } });
  if (open >= MAX_OPEN) throw new AppError("You have many open tickets. Please reply in one of them.", 429, "TOO_MANY_TICKETS");
  return prisma.supportTicket.create({
    data: {
      userId: user.id,
      subject: input.subject,
      category: input.category,
      messages: { create: { authorId: user.id, authorEmail: user.email, body: input.body } },
    },
    select: ticketSummary,
  });
};

export const getMyTicket = async (userId: string, id: string) => {
  const ticket = await prisma.supportTicket.findFirst({
    where: { id, userId },
    select: {
      ...ticketSummary,
      messages: {
        where: { internal: false },
        select: { id: true, fromStaff: true, authorEmail: true, body: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!ticket) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
  // staff names stay private: the customer sees "DiceLogin support"
  return { ...ticket, messages: ticket.messages.map((m) => ({ ...m, authorEmail: m.fromStaff ? "DiceLogin support" : m.authorEmail })) };
};

export const customerReply = async (user: { id: string; email: string }, id: string, body: string) => {
  const ticket = await prisma.supportTicket.findFirst({ where: { id, userId: user.id } });
  if (!ticket) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
  const now = new Date();
  await prisma.$transaction([
    prisma.ticketMessage.create({ data: { ticketId: id, authorId: user.id, authorEmail: user.email, body } }),
    // a reply re-opens a closed ticket
    prisma.supportTicket.update({ where: { id }, data: { status: "open", lastMessageAt: now } }),
  ]);
};

export const customerClose = async (userId: string, id: string) => {
  const { count } = await prisma.supportTicket.updateMany({ where: { id, userId }, data: { status: "closed" } });
  if (!count) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
};

// ─── Staff ───────────────────────────────────────────────────

export const listTickets = async (opts: { status?: string; mine?: string; unassigned?: boolean; q?: string; paging: Paging }) => {
  const where: Prisma.SupportTicketWhereInput = {};
  if (opts.status) where.status = opts.status;
  if (opts.mine) where.assignedToId = opts.mine;
  else if (opts.unassigned) where.assignedToId = null;
  if (opts.q) {
    const n = Number(opts.q.replace(/^#/, ""));
    where.OR = [
      { subject: { contains: opts.q, mode: "insensitive" } },
      { user: { email: { contains: opts.q, mode: "insensitive" } } },
      ...(Number.isInteger(n) && n > 0 ? [{ number: n }] : []),
    ];
  }
  const [items, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      select: { ...ticketSummary, user: { select: { id: true, email: true } }, assignedTo: { select: { id: true, email: true } } },
      orderBy: [{ priority: "asc" }, { lastMessageAt: "desc" }, { id: "desc" }],
      ...pageArgs(opts.paging),
    }),
    prisma.supportTicket.count({ where }),
  ]);
  return paged(items, total, opts.paging);
};

export const getTicket = async (id: string) => {
  const ticket = await prisma.supportTicket.findUnique({
    where: { id },
    select: {
      ...ticketSummary,
      user: { select: { id: true, email: true, createdAt: true, suspendedAt: true } },
      assignedTo: { select: { id: true, email: true } },
      messages: {
        select: { id: true, fromStaff: true, internal: true, authorEmail: true, body: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!ticket) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
  return ticket;
};

export const staffReply = async (staff: { id: string; email: string }, id: string, body: string, internal: boolean) => {
  const ticket = await prisma.supportTicket.findUnique({ where: { id }, select: { id: true, assignedToId: true } });
  if (!ticket) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
  await prisma.$transaction([
    prisma.ticketMessage.create({
      data: { ticketId: id, authorId: staff.id, authorEmail: staff.email, fromStaff: true, internal, body },
    }),
    prisma.supportTicket.update({
      where: { id },
      data: internal
        ? { assignedToId: ticket.assignedToId ?? staff.id }
        : { status: "pending", lastMessageAt: new Date(), assignedToId: ticket.assignedToId ?? staff.id },
    }),
  ]);
};

export const updateTicket = async (id: string, data: { status?: string; priority?: string; assignedToId?: string | null }) => {
  if (data.assignedToId) {
    const staff = await prisma.user.findFirst({ where: { id: data.assignedToId, role: { in: [...TICKET_ROLES] } } });
    if (!staff) throw new AppError("Assign the ticket to someone on the support team.", 400, "NOT_STAFF");
  }
  return prisma.supportTicket.update({ where: { id }, data, select: { ...ticketSummary, user: { select: { email: true } } } });
};

/** Staff who can work on tickets, for the "Assigned to" picker. */
export const TICKET_ROLES = ["SUPER_ADMIN", "ADMIN", "SUPPORT"] as const;
export const ticketStaff = () =>
  prisma.user.findMany({
    where: { role: { in: [...TICKET_ROLES] }, suspendedAt: null },
    select: { id: true, email: true, role: true },
    orderBy: { email: "asc" },
  });

// ─── Saved replies ───────────────────────────────────────────
// Visible to the writer, plus everyone's shared ones. The writer, a Super admin or an Admin may change one.

type Staff = { id: string; email: string; role: string };
const replySelect = { id: true, title: true, body: true, shared: true, createdById: true, createdByEmail: true, updatedAt: true } as const;

export const listSavedReplies = (staff: Staff) =>
  prisma.savedReply.findMany({
    where: { OR: [{ shared: true }, { createdById: staff.id }] },
    select: replySelect,
    orderBy: { title: "asc" },
    take: 500,
  });

export const createSavedReply = (staff: Staff, data: { title: string; body: string; shared: boolean }) =>
  prisma.savedReply.create({ data: { ...data, createdById: staff.id, createdByEmail: staff.email }, select: replySelect });

const ownReply = async (staff: Staff, id: string) => {
  const reply = await prisma.savedReply.findUnique({ where: { id }, select: { id: true, title: true, createdById: true, shared: true } });
  if (!reply || (!reply.shared && reply.createdById !== staff.id)) throw new AppError("Saved reply not found", 404, "REPLY_NOT_FOUND");
  if (reply.createdById !== staff.id && staff.role !== "SUPER_ADMIN" && staff.role !== "ADMIN")
    throw new AppError("Only the person who wrote it, or an admin, can change this reply.", 403, "NOT_YOURS");
  return reply;
};

export const updateSavedReply = async (staff: Staff, id: string, data: { title?: string; body?: string; shared?: boolean }) => {
  await ownReply(staff, id);
  return prisma.savedReply.update({ where: { id }, data, select: replySelect });
};

export const deleteSavedReply = async (staff: Staff, id: string) => {
  const reply = await ownReply(staff, id);
  await prisma.savedReply.delete({ where: { id } });
  return reply;
};
