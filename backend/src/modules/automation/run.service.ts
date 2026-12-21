import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";
import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import type { Workspace } from "../../middlewares/workspace.js";
import { emitEvent } from "./webhook.service.js";

// Runs and tasks — "do this on these profiles". The server only keeps the list; a DiceLogin app
// with "Run tasks on this computer" on claims tasks, runs them where the browsers are, and reports back.

export const KINDS = ["open", "close", "flow", "script", "cookies"] as const;
export type Kind = (typeof KINDS)[number];
/** what an app that doesn't say which kinds it knows can run (0.1.6 and older) */
const FIRST_KINDS: Kind[] = ["open", "close", "flow", "script"];

/** Cookie Robot needs somewhere to go */
export const assertCookieParams = (params: Record<string, unknown> | null | undefined) => {
  const p = (params ?? {}) as { sites?: string[]; minSeconds?: number; maxSeconds?: number };
  if (!p.sites?.length) throw new AppError("Add at least one site for Cookie Robot to visit.", 400, "NO_SITES");
  if ((p.maxSeconds ?? 120) < (p.minSeconds ?? 3)) throw new AppError("The longest time on a page must be at least the shortest.", 400, "INVALID_TIMES");
};

const MAX_PROFILES = 500;
const SCRIPT_RE = /^[\w .-]{1,80}\.(m?js|cjs)$/;

export type RunInput = {
  name?: string;
  kind: Kind;
  profileIds: string[];
  flowId?: string | null;
  scriptName?: string | null;
  /** { closeAfterMin?, headless?, closeWhenDone?, vars?: { [profileId]: { name: value } } } */
  params?: Record<string, unknown> | null;
  deviceId?: string | null;
  deviceName?: string;
  runAt?: Date;
  scheduleId?: string | null;
  source?: "app" | "api" | "schedule";
};

/** Profiles of this team the person may use (group access) — in the order asked */
const visibleProfiles = async (ws: Pick<Workspace, "ownerId" | "groupIds">, ids: string[]) => {
  const rows = await prisma.profile.findMany({
    where: {
      id: { in: ids },
      userId: ws.ownerId,
      deletedAt: null,
      ...(ws.groupIds ? { groupId: { in: ws.groupIds } } : {}),
    },
    select: { id: true, name: true },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter((r): r is { id: string; name: string } => !!r);
};

export const createRun = async (ws: Pick<Workspace, "ownerId" | "groupIds">, createdBy: string, input: RunInput) => {
  const ids = [...new Set(input.profileIds)].slice(0, MAX_PROFILES + 1);
  if (!ids.length) throw new AppError("Choose at least one profile.", 400, "NO_PROFILES");
  if (ids.length > MAX_PROFILES) throw new AppError(`Up to ${MAX_PROFILES} profiles in one run.`, 400, "TOO_MANY_PROFILES");
  if (input.kind === "flow") {
    if (!input.flowId || !(await prisma.flow.findFirst({ where: { id: input.flowId, ownerId: ws.ownerId }, select: { id: true } }))) {
      throw new AppError("Choose a flow.", 400, "FLOW_NOT_FOUND");
    }
  }
  if (input.kind === "script" && !SCRIPT_RE.test(input.scriptName ?? "")) {
    throw new AppError("Choose a script (a .js file in the computer's scripts folder).", 400, "INVALID_SCRIPT");
  }
  if (input.kind === "cookies") assertCookieParams(input.params);
  const profiles = await visibleProfiles(ws, ids);
  if (!profiles.length) throw new AppError("None of these profiles can be used.", 404, "PROFILE_NOT_FOUND");

  const runAt = input.runAt ?? new Date();
  const params = (input.params ?? undefined) as Prisma.InputJsonValue | undefined;
  return prisma.run.create({
    data: {
      ownerId: ws.ownerId,
      name: (input.name ?? "").slice(0, 120),
      kind: input.kind,
      flowId: input.kind === "flow" ? input.flowId : null,
      scriptName: input.kind === "script" ? input.scriptName : null,
      params,
      source: input.source ?? "app",
      scheduleId: input.scheduleId ?? null,
      createdBy,
      tasks: {
        create: profiles.map((p) => ({
          ownerId: ws.ownerId,
          scheduleId: input.scheduleId ?? null,
          profileId: p.id,
          profileName: p.name.slice(0, 120),
          kind: input.kind,
          flowId: input.kind === "flow" ? input.flowId : null,
          scriptName: input.kind === "script" ? input.scriptName : null,
          params,
          runAt,
          deviceId: input.deviceId ?? null,
          deviceName: input.deviceName?.slice(0, 80) ?? "",
        })),
      },
    },
    select: { id: true, name: true, kind: true, createdAt: true, _count: { select: { tasks: true } } },
  });
};

const STATUSES = ["queued", "running", "done", "failed", "cancelled", "missed"] as const;

const summarize = (tasks: { status: string }[]) => {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<(typeof STATUSES)[number], number>;
  for (const t of tasks) counts[t.status as keyof typeof counts] = (counts[t.status as keyof typeof counts] ?? 0) + 1;
  const open = counts.queued + counts.running;
  return { counts, total: tasks.length, finished: !open };
};

/** The team's runs, newest first: one page, or (no paging: desktop app 0.1.0) the last 50 */
export const listRuns = async (ownerId: string, paging?: Paging) => {
  const p = paging ?? { page: 1, perPage: 50 };
  const [runs, total] = await Promise.all([
    prisma.run.findMany({
      where: { ownerId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { tasks: { select: { status: true } } },
      ...pageArgs(p),
    }),
    prisma.run.count({ where: { ownerId } }),
  ]);
  return paged(
    runs.map(({ tasks, ...r }) => ({ ...r, ...summarize(tasks) })),
    total,
    p,
  );
};

export const getRun = async (ownerId: string, id: string) => {
  const run = await prisma.run.findFirst({
    where: { id, ownerId },
    include: { tasks: { orderBy: { createdAt: "asc" } } },
  });
  if (!run) throw new AppError("Run not found", 404, "RUN_NOT_FOUND");
  return { ...run, ...summarize(run.tasks) };
};

/** Stop what hasn't started; running tasks finish on their computer (it checks before each step) */
export const cancelRun = async (ownerId: string, id: string) => {
  const run = await prisma.run.findFirst({ where: { id, ownerId }, select: { id: true } });
  if (!run) throw new AppError("Run not found", 404, "RUN_NOT_FOUND");
  const { count } = await prisma.task.updateMany({ where: { runId: id, status: "queued" }, data: { status: "cancelled", finishedAt: new Date() } });
  await prisma.task.updateMany({ where: { runId: id, status: "running" }, data: { error: "Cancelled" } });
  return { cancelled: count };
};

/**
 * A DiceLogin app takes up to `limit` tasks that are due: its own, or ones any computer may run.
 * Only profiles this person can see. Each task goes to one computer only.
 */
export const claimTasks = async (ws: Pick<Workspace, "ownerId" | "groupIds">, device: { deviceId: string; deviceName: string }, limit: number, kinds?: unknown) => {
  const take = Math.min(Math.max(limit, 0), 10);
  if (!take) return [];
  const known = Array.isArray(kinds) ? KINDS.filter((k) => kinds.includes(k)) : FIRST_KINDS;
  const candidates = await prisma.task.findMany({
    where: {
      ownerId: ws.ownerId,
      kind: { in: known },
      status: "queued",
      runAt: { lte: new Date() },
      OR: [{ deviceId: device.deviceId }, { deviceId: null }],
    },
    orderBy: [{ runAt: "asc" }, { createdAt: "asc" }],
    take: take * 3,
  });
  if (!candidates.length) return [];
  const allowed = new Set((await visibleProfiles(ws, [...new Set(candidates.map((c) => c.profileId))])).map((p) => p.id));
  const claimed = [];
  for (const t of candidates) {
    if (claimed.length >= take) break;
    if (!allowed.has(t.profileId)) continue;
    const { count } = await prisma.task.updateMany({
      where: { id: t.id, status: "queued" },
      data: { status: "running", claimedAt: new Date(), deviceId: device.deviceId, deviceName: device.deviceName },
    });
    if (count) claimed.push(t);
  }
  // the flows' steps go along, so the app needs no extra request
  const flowIds = [...new Set(claimed.map((t) => t.flowId).filter((f): f is string => !!f))];
  const flows = flowIds.length ? await prisma.flow.findMany({ where: { id: { in: flowIds } }, select: { id: true, name: true, steps: true } }) : [];
  const flowOf = new Map(flows.map((f) => [f.id, f]));
  return claimed.map((t) => ({
    id: t.id,
    runId: t.runId,
    profileId: t.profileId,
    profileName: t.profileName,
    kind: t.kind,
    scriptName: t.scriptName,
    params: t.params,
    flow: t.flowId ? (flowOf.get(t.flowId) ?? null) : null,
  }));
};

/** Is the task still wanted? (the app asks between steps, so Cancel stops a long flow) */
export const taskCancelled = async (ownerId: string, id: string) => {
  const t = await prisma.task.findFirst({ where: { id, ownerId }, select: { status: true, error: true } });
  return !t || t.status === "cancelled" || t.error === "Cancelled";
};

export const finishTask = async (
  ownerId: string,
  id: string,
  deviceId: string,
  input: { status: "done" | "failed"; result?: Record<string, unknown> | null; log?: string; error?: string | null },
) => {
  const task = await prisma.task.findFirst({ where: { id, ownerId }, select: { id: true, runId: true, deviceId: true, status: true } });
  if (!task) throw new AppError("Task not found", 404, "TASK_NOT_FOUND");
  if (task.deviceId !== deviceId) throw new AppError("This task belongs to another computer.", 409, "NOT_YOUR_TASK");
  if (task.status !== "running") return { ok: true };
  await prisma.task.update({
    where: { id },
    data: {
      status: input.status,
      finishedAt: new Date(),
      result: (input.result ?? undefined) as Prisma.InputJsonValue | undefined,
      log: input.log?.slice(-64_000),
      error: input.error?.slice(0, 2000) ?? null,
    },
  });
  // the whole run is over → webhook
  const left = await prisma.task.count({ where: { runId: task.runId, status: { in: ["queued", "running"] } } });
  if (!left) {
    const run = await getRun(ownerId, task.runId);
    emitEvent(ownerId, "run.finished", { runId: run.id, name: run.name, kind: run.kind, source: run.source, counts: run.counts });
  }
  return { ok: true };
};

/** Tasks of a schedule that no computer took within 30 minutes are marked missed (not run late) */
export const markMissed = async (now = new Date()) => {
  const { count } = await prisma.task.updateMany({
    where: { status: "queued", scheduleId: { not: null }, runAt: { lt: new Date(now.getTime() - 30 * 60_000) } },
    data: { status: "missed", finishedAt: now, error: "The computer wasn't running DiceLogin with tasks on at that time." },
  });
  return count;
};
