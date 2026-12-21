import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { assertCookieParams, createRun, markMissed } from "./run.service.js";

// Schedules — stored here; when one is due the server queues tasks for the chosen computer.
// That computer runs them if DiceLogin is open there with tasks on; otherwise they're marked "missed".

const DAY = 86_400_000;

/** The UTC offset (ms) of a time zone at an instant, e.g. +6 h for Asia/Dhaka */
export const tzOffset = (timeZone: string, at: Date) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
};

/** Local wall time in a time zone → the real instant (handles DST shifts) */
export const zonedToUtc = (timeZone: string, y: number, m: number, d: number, hh: number, mm: number) => {
  const guess = Date.UTC(y, m, d, hh, mm);
  let t = guess - tzOffset(timeZone, new Date(guess));
  t = guess - tzOffset(timeZone, new Date(t));
  return new Date(t);
};

export type ScheduleTiming = { mode: string; times: string[]; days: number[]; everyHours: number | null; timezone: string };

/** The next time strictly after `after` */
export const nextRunAfter = (s: ScheduleTiming, after: Date): Date | null => {
  if (s.mode === "interval") {
    if (!s.everyHours || s.everyHours < 1) return null;
    return new Date(after.getTime() + s.everyHours * 3_600_000);
  }
  const days = s.days.length ? s.days : [0, 1, 2, 3, 4, 5, 6];
  let best: Date | null = null;
  // today and the next 7 days, in the schedule's time zone
  const local = new Date(after.getTime() + tzOffset(s.timezone, after));
  for (let i = 0; i <= 7; i++) {
    const day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + i * DAY);
    if (!days.includes(day.getUTCDay())) continue;
    for (const t of s.times) {
      const [hh, mm] = t.split(":").map(Number);
      const at = zonedToUtc(s.timezone, day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hh, mm);
      if (at > after && (!best || at < best)) best = at;
    }
    if (best) return best;
  }
  return best;
};

export type ScheduleInput = {
  name: string;
  profileIds: string[];
  groupId: string | null;
  action: "open" | "flow" | "script" | "cookies";
  flowId: string | null;
  scriptName: string | null;
  params: Record<string, unknown> | null;
  mode: "times" | "interval";
  times: string[];
  days: number[];
  everyHours: number | null;
  timezone: string;
  deviceId: string;
  deviceName: string;
  active: boolean;
};

const assertTiming = (s: ScheduleInput) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: s.timezone });
  } catch {
    throw new AppError("Unknown time zone.", 400, "INVALID_TIMEZONE");
  }
  if (s.mode === "times" && !s.times.length) throw new AppError("Add at least one time.", 400, "INVALID_SCHEDULE");
  if (s.mode === "interval" && !s.everyHours) throw new AppError("Choose how many hours apart.", 400, "INVALID_SCHEDULE");
  if (!s.profileIds.length && !s.groupId) throw new AppError("Choose profiles or a group.", 400, "INVALID_SCHEDULE");
};

const data = (s: ScheduleInput) => ({
  name: s.name,
  profileIds: [...new Set(s.profileIds)],
  groupId: s.groupId,
  action: s.action,
  flowId: s.action === "flow" ? s.flowId : null,
  scriptName: s.action === "script" ? s.scriptName : null,
  params: (s.params ?? Prisma.DbNull) as Prisma.InputJsonValue,
  mode: s.mode,
  times: s.mode === "times" ? [...new Set(s.times)].sort() : [],
  days: s.mode === "times" ? [...new Set(s.days)].sort() : [],
  everyHours: s.mode === "interval" ? s.everyHours : null,
  timezone: s.timezone,
  deviceId: s.deviceId,
  deviceName: s.deviceName,
  active: s.active,
});

const assertTargets = async (ownerId: string, s: ScheduleInput) => {
  if (s.action === "cookies") assertCookieParams(s.params);
  if (s.groupId && !(await prisma.profileGroup.findFirst({ where: { id: s.groupId, userId: ownerId }, select: { id: true } }))) {
    throw new AppError("Group not found", 404, "GROUP_NOT_FOUND");
  }
  if (s.action === "flow" && !(s.flowId && (await prisma.flow.findFirst({ where: { id: s.flowId, ownerId }, select: { id: true } })))) {
    throw new AppError("Choose a flow.", 400, "FLOW_NOT_FOUND");
  }
};

export const listSchedules = (ownerId: string) => prisma.schedule.findMany({ where: { ownerId }, orderBy: { createdAt: "asc" } });

export const createSchedule = async (ownerId: string, createdBy: string, s: ScheduleInput) => {
  assertTiming(s);
  await assertTargets(ownerId, s);
  if ((await prisma.schedule.count({ where: { ownerId } })) >= 100) throw new AppError("Up to 100 schedules.", 400, "TOO_MANY_SCHEDULES");
  const d = data(s);
  return prisma.schedule.create({ data: { ...d, ownerId, createdBy, nextRunAt: s.active ? nextRunAfter(d, new Date()) : null } });
};

export const updateSchedule = async (ownerId: string, id: string, s: ScheduleInput) => {
  const row = await prisma.schedule.findFirst({ where: { id, ownerId }, select: { id: true } });
  if (!row) throw new AppError("Schedule not found", 404, "SCHEDULE_NOT_FOUND");
  assertTiming(s);
  await assertTargets(ownerId, s);
  const d = data(s);
  return prisma.schedule.update({ where: { id }, data: { ...d, nextRunAt: s.active ? nextRunAfter(d, new Date()) : null } });
};

export const deleteSchedule = async (ownerId: string, id: string) => {
  const { count } = await prisma.schedule.deleteMany({ where: { id, ownerId } });
  if (!count) throw new AppError("Schedule not found", 404, "SCHEDULE_NOT_FOUND");
  // what it queued and nobody ran yet goes too
  await prisma.task.updateMany({ where: { scheduleId: id, status: "queued" }, data: { status: "cancelled", finishedAt: new Date() } });
};

/** Due schedules → tasks for their computer. Called every 30 s (and by tests). */
export const tickSchedules = async (now = new Date()) => {
  await markMissed(now);
  const due = await prisma.schedule.findMany({ where: { active: true, nextRunAt: { lte: now } }, take: 100 });
  let queued = 0;
  for (const s of due) {
    // move it forward first, so a slow or failing run never fires twice
    const next = nextRunAfter(s, now);
    const { count } = await prisma.schedule.updateMany({
      where: { id: s.id, nextRunAt: s.nextRunAt },
      data: { lastRunAt: now, nextRunAt: next },
    });
    if (!count) continue; // another server process took it
    try {
      const groupProfiles = s.groupId
        ? (await prisma.profile.findMany({ where: { userId: s.ownerId, groupId: s.groupId, deletedAt: null }, select: { id: true } })).map((p) => p.id)
        : [];
      const run = await createRun({ ownerId: s.ownerId, groupIds: null }, `Schedule "${s.name}"`, {
        name: s.name,
        kind: s.action as "open" | "flow" | "script" | "cookies",
        profileIds: [...s.profileIds, ...groupProfiles],
        flowId: s.flowId,
        scriptName: s.scriptName,
        params: (s.params as Record<string, unknown> | null) ?? null,
        deviceId: s.deviceId,
        deviceName: s.deviceName,
        runAt: now,
        scheduleId: s.id,
        source: "schedule",
      });
      queued += run._count.tasks;
    } catch (err) {
      console.error(`schedule ${s.id} failed:`, (err as Error).message);
    }
  }
  return { due: due.length, queued };
};

let timer: NodeJS.Timeout | null = null;
export const startScheduler = () => {
  if (timer) return;
  timer = setInterval(() => void tickSchedules().catch((err) => console.error("scheduler:", (err as Error).message)), 30_000);
  timer.unref?.();
};
