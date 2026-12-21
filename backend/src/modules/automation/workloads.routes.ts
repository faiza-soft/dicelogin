import { pagingFrom } from "../../shared/utils/paging.js";
import { Router, type Request, type Router as ExpressRouter } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_EDIT, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { isDesktopClient } from "../../shared/utils/authTransport.js";
import AppError from "../../shared/errors/AppError.js";
import prisma from "../../database/prisma.js";
import { audit } from "../audit/audit.service.js";
import { countSteps, flowStepsSchema } from "./flow.schema.js";
import { KINDS, cancelRun, claimTasks, createRun, finishTask, getRun, listRuns, taskCancelled } from "./run.service.js";
import { createSchedule, deleteSchedule, listSchedules, updateSchedule } from "./schedule.service.js";

// Automation workloads (P6): flows, runs (bulk / API), tasks for the desktop app, schedules.

const pid = (req: Request) => String(req.params.id);
const DEVICE_RE = /^[a-zA-Z0-9-]{8,64}$/;

const paramsSchema = z
  .object({
    closeAfterMin: z.number().int().min(1).max(24 * 60).optional(),
    headless: z.boolean().optional(),
    closeWhenDone: z.boolean().optional(),
    /** per-profile values for {{variables}} — { profileId: { name: value } } */
    vars: z.record(z.string(), z.record(z.string(), z.string().max(2000))).optional(),
    /** values for every profile */
    common: z.record(z.string(), z.string().max(2000)).optional(),
    timeoutMin: z.number().int().min(1).max(120).optional(),
    /** Cookie Robot: the sites it visits, pages on each, and how long it stays on a page */
    sites: z.array(z.url({ protocol: /^https?$/, error: "Site addresses start with https://" }).max(500)).min(1).max(100).optional(),
    pagesPerSite: z.number().int().min(1).max(5).optional(),
    minSeconds: z.number().int().min(3).max(120).optional(),
    maxSeconds: z.number().int().min(3).max(120).optional(),
  })
  .strict();

// ─── Flows ───
const flowSchema = z.object({
  name: z.string().trim().min(1, "Give the flow a name").max(80),
  description: z.string().trim().max(500).default(""),
  steps: flowStepsSchema,
});

export const flowsRouter: ExpressRouter = Router();
flowsRouter.use(isAuth, withWorkspace);
flowsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, flows: await prisma.flow.findMany({ where: { ownerId: req.ws!.ownerId }, orderBy: { updatedAt: "desc" } }) });
  }),
);
flowsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const flow = await prisma.flow.findFirst({ where: { id: pid(req), ownerId: req.ws!.ownerId } });
    if (!flow) throw new AppError("Flow not found", 404, "FLOW_NOT_FOUND");
    res.json({ success: true, flow });
  }),
);
const checkSize = (steps: Parameters<typeof countSteps>[0]) => {
  if (countSteps(steps) > 500) throw new AppError("A flow can have up to 500 steps in all.", 400, "FLOW_TOO_BIG");
};
flowsRouter.post(
  "/",
  requireRole(...CAN_EDIT),
  validateBody(flowSchema),
  asyncHandler(async (req, res) => {
    checkSize(req.body.steps);
    if ((await prisma.flow.count({ where: { ownerId: req.ws!.ownerId } })) >= 200) throw new AppError("Up to 200 flows.", 400, "TOO_MANY_FLOWS");
    const flow = await prisma.flow.create({
      data: { ...req.body, steps: req.body.steps as Prisma.InputJsonValue, ownerId: req.ws!.ownerId, createdBy: req.user!.email },
    });
    res.status(201).json({ success: true, flow });
  }),
);
flowsRouter.patch(
  "/:id",
  requireRole(...CAN_EDIT),
  validateBody(flowSchema),
  asyncHandler(async (req, res) => {
    checkSize(req.body.steps);
    const { count } = await prisma.flow.updateMany({
      where: { id: pid(req), ownerId: req.ws!.ownerId },
      data: { ...req.body, steps: req.body.steps as Prisma.InputJsonValue },
    });
    if (!count) throw new AppError("Flow not found", 404, "FLOW_NOT_FOUND");
    res.json({ success: true, flow: await prisma.flow.findUnique({ where: { id: pid(req) } }) });
  }),
);
flowsRouter.delete(
  "/:id",
  requireRole(...CAN_EDIT),
  asyncHandler(async (req, res) => {
    const { count } = await prisma.flow.deleteMany({ where: { id: pid(req), ownerId: req.ws!.ownerId } });
    if (!count) throw new AppError("Flow not found", 404, "FLOW_NOT_FOUND");
    res.json({ success: true });
  }),
);

// ─── Runs ───
const runSchema = z.object({
  name: z.string().trim().max(120).optional(),
  kind: z.enum(KINDS),
  profileIds: z.array(z.string().max(40)).min(1).max(500),
  flowId: z.string().max(40).nullable().optional(),
  scriptName: z.string().max(100).nullable().optional(),
  params: paramsSchema.nullable().optional(),
  /** run on this computer only (desktop device id); omitted = any computer of the team with tasks on */
  deviceId: z.string().regex(DEVICE_RE).nullable().optional(),
  deviceName: z.string().max(80).optional(),
});

export const runsRouter: ExpressRouter = Router();
runsRouter.use(isAuth, withWorkspace);
runsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const list = await listRuns(req.ws!.ownerId, req.query.page ? pagingFrom(req.query) : undefined);
    // runs: what the desktop app 0.1.0 reads
    res.json({ success: true, ...list, runs: list.items });
  }),
);
runsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json({ success: true, run: await getRun(req.ws!.ownerId, pid(req)) });
  }),
);
runsRouter.post(
  "/",
  validateBody(runSchema),
  asyncHandler(async (req, res) => {
    // a team member may run what they can open; changing profiles in bulk isn't part of a run
    const run = await createRun(req.ws!, req.user!.email, { ...req.body, source: req.apiKey ? "api" : "app" });
    audit(req, "run.create", { type: "profile", name: `${run._count.tasks} profiles` }, { kind: req.body.kind, runId: run.id });
    res.status(201).json({ success: true, run });
  }),
);
runsRouter.post(
  "/:id/cancel",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await cancelRun(req.ws!.ownerId, pid(req))) });
  }),
);

// ─── Tasks — only the desktop app takes and reports them ───
export const tasksRouter: ExpressRouter = Router();
tasksRouter.use(isAuth, withWorkspace, (req, _res, next) =>
  isDesktopClient(req) ? next() : next(new AppError("Only the DiceLogin app runs tasks.", 403, "DESKTOP_ONLY")),
);
const deviceOf = (b: Record<string, unknown>) => {
  const deviceId = typeof b.deviceId === "string" ? b.deviceId : "";
  if (!DEVICE_RE.test(deviceId)) throw new AppError("Unknown device.", 400, "INVALID_DEVICE");
  return { deviceId, deviceName: typeof b.deviceName === "string" ? b.deviceName.slice(0, 80) : "" };
};
tasksRouter.post(
  "/claim",
  asyncHandler(async (req, res) => {
    const limit = Number(req.body?.limit ?? 1);
    res.json({ success: true, tasks: await claimTasks(req.ws!, deviceOf(req.body ?? {}), Number.isFinite(limit) ? limit : 1, req.body?.kinds) });
  }),
);
tasksRouter.get(
  "/:id/cancelled",
  asyncHandler(async (req, res) => {
    res.json({ success: true, cancelled: await taskCancelled(req.ws!.ownerId, pid(req)) });
  }),
);
tasksRouter.post(
  "/:id/finish",
  validateBody(
    z.object({
      deviceId: z.string().regex(DEVICE_RE),
      status: z.enum(["done", "failed"]),
      result: z.record(z.string(), z.unknown()).nullable().optional(),
      log: z.string().max(200_000).optional(),
      error: z.string().max(5000).nullable().optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await finishTask(req.ws!.ownerId, pid(req), req.body.deviceId, req.body)) });
  }),
);

// ─── Schedules ───
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const scheduleSchema = z.object({
  name: z.string().trim().min(1, "Give the schedule a name").max(80),
  profileIds: z.array(z.string().max(40)).max(500).default([]),
  groupId: z.string().max(40).nullable().default(null),
  action: z.enum(["open", "flow", "script", "cookies"]),
  flowId: z.string().max(40).nullable().default(null),
  scriptName: z.string().max(100).regex(/^[\w .-]{1,80}\.(m?js|cjs)$/).nullable().default(null),
  params: paramsSchema.nullable().default(null),
  mode: z.enum(["times", "interval"]).default("times"),
  times: z.array(z.string().regex(TIME_RE, "Times look like 09:30")).max(24).default([]),
  days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  everyHours: z.number().int().min(1).max(168).nullable().default(null),
  timezone: z.string().max(60).default("UTC"),
  deviceId: z.string().regex(DEVICE_RE, "Choose the computer that runs it"),
  deviceName: z.string().max(80).default(""),
  active: z.boolean().default(true),
});

export const schedulesRouter: ExpressRouter = Router();
schedulesRouter.use(isAuth, withWorkspace);
schedulesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, schedules: await listSchedules(req.ws!.ownerId) });
  }),
);
schedulesRouter.post(
  "/",
  requireRole(...CAN_EDIT),
  validateBody(scheduleSchema),
  asyncHandler(async (req, res) => {
    const schedule = await createSchedule(req.ws!.ownerId, req.user!.email, req.body);
    audit(req, "schedule.create", { type: "profile", name: schedule.name }, { action: schedule.action });
    res.status(201).json({ success: true, schedule });
  }),
);
schedulesRouter.put(
  "/:id",
  requireRole(...CAN_EDIT),
  validateBody(scheduleSchema),
  asyncHandler(async (req, res) => {
    res.json({ success: true, schedule: await updateSchedule(req.ws!.ownerId, pid(req), req.body) });
  }),
);
schedulesRouter.delete(
  "/:id",
  requireRole(...CAN_EDIT),
  asyncHandler(async (req, res) => {
    await deleteSchedule(req.ws!.ownerId, pid(req));
    res.json({ success: true });
  }),
);
