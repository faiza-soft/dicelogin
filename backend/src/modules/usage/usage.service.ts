import prisma from "../../database/prisma.js";

// Usage statistics — from ProfileSession (one row per stretch a profile was open on a computer).
// A session counts on the day it started (UTC). A computer that crashed has no end: its last heartbeat is used.

const DAY = 86_400_000;
const MAX_ROWS = 50_000;

const durationMs = (s: { startedAt: Date; lastSeenAt: Date; endedAt: Date | null }) =>
  Math.max(0, (s.endedAt ?? s.lastSeenAt).getTime() - s.startedAt.getTime());

const hours = (ms: number) => Math.round((ms / 3_600_000) * 100) / 100;

export const clampDays = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(Math.max(Math.round(n), 1), 365) : 30;
};

const sessionsSince = (ownerId: string, days: number) =>
  prisma.profileSession.findMany({
    where: { ownerId, startedAt: { gte: new Date(Date.now() - days * DAY) } },
    orderBy: { startedAt: "desc" },
    take: MAX_ROWS,
  });

export const usageStats = async (ownerId: string, days: number) => {
  const rows = await sessionsSince(ownerId, days);

  // every day in the range, oldest first (empty days included so charts have no gaps)
  const byDay = new Map<string, { opens: number; ms: number }>();
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    byDay.set(new Date(today.getTime() - i * DAY).toISOString().slice(0, 10), { opens: 0, ms: 0 });
  }
  const byProfile = new Map<string, { name: string; opens: number; ms: number }>();
  const byMember = new Map<string, { opens: number; ms: number }>();
  let totalMs = 0;

  for (const s of rows) {
    const ms = durationMs(s);
    totalMs += ms;
    const d = byDay.get(s.startedAt.toISOString().slice(0, 10));
    if (d) {
      d.opens++;
      d.ms += ms;
    }
    const p = byProfile.get(s.profileId) ?? { name: s.profileName, opens: 0, ms: 0 };
    p.opens++;
    p.ms += ms;
    byProfile.set(s.profileId, p);
    const who = s.userEmail || "—";
    const m = byMember.get(who) ?? { opens: 0, ms: 0 };
    m.opens++;
    m.ms += ms;
    byMember.set(who, m);
  }

  // current names (a renamed profile shows its new name)
  const ids = [...byProfile.keys()];
  const current = ids.length
    ? await prisma.profile.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, deletedAt: true } })
    : [];
  for (const c of current) {
    const p = byProfile.get(c.id);
    if (p) p.name = c.name + (c.deletedAt ? " (deleted)" : "");
  }

  return {
    days,
    totals: { opens: rows.length, hours: hours(totalMs), profiles: byProfile.size, truncated: rows.length >= MAX_ROWS },
    byDay: [...byDay.entries()].map(([date, v]) => ({ date, opens: v.opens, hours: hours(v.ms) })),
    topProfiles: [...byProfile.entries()]
      .map(([profileId, v]) => ({ profileId, name: v.name, opens: v.opens, hours: hours(v.ms) }))
      .sort((a, b) => b.hours - a.hours || b.opens - a.opens)
      .slice(0, 10),
    byMember: [...byMember.entries()]
      .map(([email, v]) => ({ email, opens: v.opens, hours: hours(v.ms) }))
      .sort((a, b) => b.hours - a.hours),
  };
};

const csvCell = (v: string | number) => {
  const s = String(v);
  // quote, and stop spreadsheet formulas (=, +, -, @) from running
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) || safe !== s ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const usageCsv = async (ownerId: string, days: number) => {
  const rows = await sessionsSince(ownerId, days);
  const head = ["Profile", "Profile ID", "Opened by", "Computer", "Opened (UTC)", "Closed (UTC)", "Minutes"];
  const lines = rows.map((s) =>
    [
      s.profileName,
      s.profileId,
      s.userEmail,
      s.deviceName,
      s.startedAt.toISOString(),
      s.endedAt ? s.endedAt.toISOString() : "",
      Math.round(durationMs(s) / 60_000),
    ]
      .map(csvCell)
      .join(","),
  );
  return [head.join(","), ...lines].join("\r\n") + "\r\n";
};
