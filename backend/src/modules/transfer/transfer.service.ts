import crypto from "crypto";
import bcrypt from "bcrypt";
import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { sendNoticeEmail } from "../../shared/utils/sendEmail.js";
import { openRead, storage, writeFrom } from "../../shared/storage/storage.js";
import type { Workspace } from "../../middlewares/workspace.js";
import { checkSecondFactor } from "../account/twoFactor.service.js";
import { assertProfileRoom, withProfileRoom } from "../billing/billing.service.js";
import { deleteOwnerSnapshots, syncUsage, workspaceKey } from "../sync/sync.service.js";
import { LOCK_TTL_MS } from "../profile/lock.service.js";
import { reencryptStream } from "./reencrypt.js";
import { ACTIVE, assertNotInTransfer, openNow } from "./transfer.guard.js";
import { isBlocked } from "../../shared/utils/suspension.js";

// Profile transfer — move profiles to another DiceLogin account.
// The sender (Owner / Admin, password and 2FA again) picks profiles and the other account's email.
// The other account accepts within 7 days; then the profiles change owner, and with withData their newest
// cloud copy is re-encrypted with the new account's key. Until then the profiles can't be opened or deleted.

export { assertNotInTransfer };

export const TRANSFER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PROFILES = 100;
const SENDS_PER_DAY = 20;
const PENDING_PER_RECIPIENT = 20;

type Me = { id: string; email: string };
type Item = { id: string; name: string; number: number; cloudCopy: boolean };

const select = {
  id: true,
  createdAt: true,
  fromUserId: true,
  fromEmail: true,
  createdBy: true,
  toEmail: true,
  status: true,
  profileIds: true,
  withData: true,
  profiles: true,
  expiresAt: true,
  finishedAt: true,
  error: true,
} as const;

const notify = (to: string, subject: string, title: string, body: string, lines: string[]) => {
  if (!process.env.EMAIL_USER) return;
  void sendNoticeEmail(to, subject, title, body, lines.slice(0, 25), { path: "/dashboard", label: "Open DiceLogin" }).catch((err) =>
    console.error("transfer email failed:", (err as Error).message),
  );
};

const itemsOf = (t: { profiles: Prisma.JsonValue }) => (Array.isArray(t.profiles) ? (t.profiles as Item[]) : []);
const listLines = (items: Item[]) => items.map((p) => `#${p.number} ${p.name || "Untitled profile"}`);

/** Ids of this workspace's profiles that are in a transfer (the list marks them) */
export const profilesInTransfer = async (ownerId: string) => {
  const rows = await prisma.profileTransfer.findMany({
    where: { fromUserId: ownerId, OR: openNow() },
    select: { profileIds: true },
  });
  return [...new Set(rows.flatMap((r) => r.profileIds))];
};

/** Profiles this workspace moved away lately — every member's app deletes their browser data from its computer */
export const profilesMovedAway = async (ownerId: string) => {
  const rows = await prisma.profileTransfer.findMany({
    where: { fromUserId: ownerId, status: "done", finishedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
    select: { profileIds: true },
  });
  return [...new Set(rows.flatMap((r) => r.profileIds))];
};

/** Pending transfers past their 7 days */
const expireOld = async () => {
  const old = await prisma.profileTransfer.findMany({ where: { status: "pending", expiresAt: { lte: new Date() } }, select: { id: true, fromEmail: true, toEmail: true, profiles: true } });
  for (const t of old) {
    const { count } = await prisma.profileTransfer.updateMany({ where: { id: t.id, status: "pending" }, data: { status: "expired", finishedAt: new Date() } });
    if (count) notify(t.fromEmail, "A profile transfer expired", "Transfer expired", `${t.toEmail} didn't accept in 7 days. The profiles stay in your account.`, listLines(itemsOf(t)));
  }
};

const verifyActor = async (actorId: string, password: string, code?: string) => {
  const user = await prisma.user.findUnique({
    where: { id: actorId },
    select: { id: true, password: true, twoFactorSecret: true, twoFactorEnabledAt: true, twoFactorLastStep: true, twoFactorBackupCodes: true },
  });
  if (!user || !user.password || !(await bcrypt.compare(password, user.password))) {
    throw new AppError("Your password isn't right.", 400, "WRONG_PASSWORD");
  }
  if (user.twoFactorEnabledAt) {
    if (!code) throw new AppError("Enter the code from your authenticator app.", 400, "TWO_FACTOR_REQUIRED");
    await checkSecondFactor(user, code);
  }
};

// ─── Sender ──────────────────────────────────────────────────

/** Before sending: which of these profiles have no cloud backup (only their settings would move) */
export const profilesWithoutCopy = async (ownerId: string, profileIds: string[]) => {
  const ids = [...new Set(profileIds)].slice(0, MAX_PROFILES);
  const [mine, copies] = await Promise.all([
    prisma.profile.findMany({ where: { id: { in: ids }, userId: ownerId, deletedAt: null }, select: { id: true } }),
    prisma.profileSnapshot.findMany({ where: { ownerId, profileId: { in: ids }, status: "ready" }, select: { profileId: true }, distinct: ["profileId"] }),
  ]);
  const withCopy = new Set(copies.map((c) => c.profileId));
  return mine.map((p) => p.id).filter((id) => !withCopy.has(id));
};

export const sendTransfer = async (
  ws: Workspace,
  actor: Me,
  input: { email: string; profileIds: string[]; withData: boolean; password: string; code?: string },
) => {
  const ids = [...new Set(input.profileIds)].filter((id) => typeof id === "string" && id);
  if (!ids.length || ids.length > MAX_PROFILES) throw new AppError(`Choose between 1 and ${MAX_PROFILES} profiles.`, 400, "INVALID_SELECTION");
  await verifyActor(actor.id, input.password, input.code);

  const email = input.email.trim().toLowerCase();
  const to = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, email: true, role: true, isVerified: true, suspendedAt: true, suspendedUntil: true },
  });
  if (!to || to.role !== "USER" || !to.isVerified || (await isBlocked(to))) {
    throw new AppError("No DiceLogin account uses this email. Ask them to sign up first.", 404, "RECIPIENT_NOT_FOUND");
  }
  if (to.id === ws.ownerId) throw new AppError("These profiles are already in this account.", 400, "SAME_ACCOUNT");

  const profiles = await prisma.profile.findMany({
    where: { id: { in: ids }, userId: ws.ownerId, deletedAt: null },
    select: { id: true, name: true, number: true },
    orderBy: { number: "asc" },
  });
  if (profiles.length !== ids.length) throw new AppError("Some of these profiles aren't in this workspace.", 404, "PROFILE_NOT_FOUND");

  const open = await prisma.profileLock.findMany({
    where: { profileId: { in: ids }, heartbeatAt: { gte: new Date(Date.now() - LOCK_TTL_MS) } },
    select: { deviceName: true },
  });
  if (open.length) throw new AppError(`Close the browser first — a profile is open on ${open[0].deviceName}.`, 409, "PROFILE_RUNNING");
  await expireOld();
  await assertNotInTransfer(ids);

  const [sentToday, waiting] = await Promise.all([
    prisma.profileTransfer.count({ where: { fromUserId: ws.ownerId, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }),
    prisma.profileTransfer.count({ where: { toUserId: to.id, status: "pending" } }),
  ]);
  if (sentToday >= SENDS_PER_DAY) throw new AppError("Too many transfers today. Try again tomorrow.", 429, "TRANSFER_LIMIT");
  if (waiting >= PENDING_PER_RECIPIENT) throw new AppError("This account has too many transfers waiting. Ask them to accept or decline some first.", 429, "TRANSFER_LIMIT");

  const withCopy = new Set(
    (
      await prisma.profileSnapshot.findMany({
        where: { ownerId: ws.ownerId, profileId: { in: ids }, status: "ready" },
        select: { profileId: true },
        distinct: ["profileId"],
      })
    ).map((s) => s.profileId),
  );
  const items: Item[] = profiles.map((p) => ({ id: p.id, name: p.name, number: p.number, cloudCopy: withCopy.has(p.id) }));

  const t = await prisma.profileTransfer.create({
    data: {
      fromUserId: ws.ownerId,
      fromEmail: ws.ownerEmail,
      createdBy: actor.email,
      toUserId: to.id,
      toEmail: to.email,
      withData: input.withData,
      profileIds: ids,
      profiles: items as unknown as Prisma.InputJsonValue,
      expiresAt: new Date(Date.now() + TRANSFER_TTL_MS),
    },
    select,
  });

  const count = items.length === 1 ? "a profile" : `${items.length} profiles`;
  notify(
    to.email,
    `${ws.ownerEmail} wants to send you ${count}`,
    "Profiles waiting for you",
    `${ws.ownerEmail} wants to move ${count} to your DiceLogin account. Open DiceLogin → Profiles → Transfers to accept or decline. The offer ends in 7 days.`,
    listLines(items),
  );
  if (actor.email.toLowerCase() !== ws.ownerEmail.toLowerCase()) {
    notify(ws.ownerEmail, `${actor.email} is sending ${count} to ${to.email}`, "Profiles on their way out", `${actor.email} sent ${count} of your workspace to ${to.email}. You can cancel it in DiceLogin → Profiles → Transfers until it's accepted.`, listLines(items));
  }

  return {
    transfer: t,
    // with "send browser data" on, these have no cloud copy: only their settings move
    noCloudCopy: input.withData ? items.filter((i) => !i.cloudCopy).map((i) => i.id) : [],
  };
};

export const cancelTransfer = async (ws: Workspace, id: string) => {
  const { count } = await prisma.profileTransfer.updateMany({
    where: { id, fromUserId: ws.ownerId, status: "pending" },
    data: { status: "cancelled", finishedAt: new Date() },
  });
  const t = await prisma.profileTransfer.findFirst({ where: { id, fromUserId: ws.ownerId }, select });
  if (!t) throw new AppError("Transfer not found", 404, "TRANSFER_NOT_FOUND");
  if (!count) throw new AppError(t.status === "moving" ? "The profiles are already moving." : "This transfer is no longer waiting.", 409, "TRANSFER_CLOSED");
  return t;
};

// ─── Both sides ──────────────────────────────────────────────

export const listTransfers = async (me: Me, ws: Workspace | null) => {
  await expireOld();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [incoming, outgoing] = await Promise.all([
    prisma.profileTransfer.findMany({
      where: { toUserId: me.id, OR: [{ status: { in: ACTIVE } }, { createdAt: { gte: since } }] },
      select,
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    ws && (ws.role === "OWNER" || ws.role === "ADMIN")
      ? prisma.profileTransfer.findMany({
          where: { fromUserId: ws.ownerId, OR: [{ status: { in: ACTIVE } }, { createdAt: { gte: since } }] },
          select,
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : Promise.resolve([]),
  ]);
  return { incoming, outgoing, waiting: incoming.filter((t) => t.status === "pending").length };
};

// ─── Recipient ───────────────────────────────────────────────

const incomingPending = async (me: Me, id: string) => {
  const t = await prisma.profileTransfer.findFirst({ where: { id, toUserId: me.id } });
  if (!t) throw new AppError("Transfer not found", 404, "TRANSFER_NOT_FOUND");
  if (t.status !== "pending" || t.expiresAt <= new Date()) throw new AppError("This transfer is no longer waiting.", 409, "TRANSFER_CLOSED");
  return t;
};

export const declineTransfer = async (me: Me, id: string) => {
  const t = await incomingPending(me, id);
  const { count } = await prisma.profileTransfer.updateMany({ where: { id, status: "pending" }, data: { status: "declined", finishedAt: new Date() } });
  if (!count) throw new AppError("This transfer is no longer waiting.", 409, "TRANSFER_CLOSED");
  notify(t.fromEmail, `${me.email} declined your profiles`, "Transfer declined", `${me.email} declined the transfer. The profiles stay in your account.`, listLines(itemsOf(t)));
  return prisma.profileTransfer.findUniqueOrThrow({ where: { id }, select });
};

/** Newest ready cloud copy of each profile in the sending workspace */
const newestCopies = async (ownerId: string, profileIds: string[]) => {
  const rows = await prisma.profileSnapshot.findMany({
    where: { ownerId, profileId: { in: profileIds }, status: "ready" },
    orderBy: { createdAt: "desc" },
  });
  const newest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!newest.has(r.profileId)) newest.set(r.profileId, r);
  return [...newest.values()];
};

export const acceptTransfer = async (me: Me, id: string) => {
  const t = await incomingPending(me, id);
  const still = await prisma.profile.findMany({ where: { id: { in: t.profileIds }, userId: t.fromUserId, deletedAt: null }, select: { id: true } });
  if (!still.length) throw new AppError("These profiles are no longer in the sender's account.", 409, "TRANSFER_EMPTY");
  await assertProfileRoom(me.id, still.length);
  if (t.withData) {
    const copies = await newestCopies(t.fromUserId, still.map((p) => p.id));
    const need = copies.reduce((a, c) => a + Number(c.sizeBytes), 0);
    if (need > 0) {
      const room = await syncUsage(me.id);
      if (room.limitBytes <= 0) throw new AppError("Your plan doesn't include cloud sync, so the browser data can't come along. Upgrade, or ask the sender to send without browser data.", 403, "PLAN_NO_SYNC");
      if (room.usedBytes + need > room.limitBytes) {
        throw new AppError(`Not enough cloud storage for their browser data (needs ${Math.ceil(need / 1048576)} MB). Delete old backups or upgrade.`, 403, "SYNC_QUOTA");
      }
    }
  }
  // from here the profiles on their way count towards the plan's limit
  await withProfileRoom(me.id, async (tx, assertRoom) => {
    await assertRoom(still.length);
    const { count } = await tx.profileTransfer.updateMany({ where: { id, status: "pending" }, data: { status: "moving" } });
    if (!count) throw new AppError("This transfer is no longer waiting.", 409, "TRANSFER_CLOSED");
  });
  void runTransfer(id);
  return prisma.profileTransfer.findUniqueOrThrow({ where: { id }, select });
};

// ─── The move ────────────────────────────────────────────────

const running = new Set<string>();

/** Copy and re-encrypt one cloud copy into the recipient's storage; returns the new row's data */
const moveCopy = async (
  snap: { profileId: string; engine: string; sizeBytes: bigint; storageKey: string; createdAt: Date; deviceName: string },
  fromKey: string,
  toKey: string,
  toUserId: string,
  fromEmail: string,
) => {
  const storageKey = `snapshots/${toUserId}/${snap.profileId}/${crypto.randomUUID()}.bin`;
  const { stream, result } = reencryptStream(await openRead(snap.storageKey), fromKey, toKey);
  await writeFrom(storageKey, stream, Number(snap.sizeBytes));
  if (result.bytes !== Number(snap.sizeBytes)) throw new Error("Backup size changed while moving");
  return {
    profileId: snap.profileId,
    ownerId: toUserId,
    createdBy: fromEmail,
    deviceName: snap.deviceName,
    engine: snap.engine,
    sizeBytes: snap.sizeBytes,
    sha256: result.sha256,
    storageKey,
    kind: "auto",
    status: "ready",
    note: `Moved from ${fromEmail}`.slice(0, 200),
    createdAt: snap.createdAt,
  };
};

/** Runs after accept (and again after a restart for a move that didn't finish). Safe to run twice. */
export const runTransfer = async (id: string) => {
  if (running.has(id)) return;
  running.add(id);
  try {
    const t = await prisma.profileTransfer.findUnique({ where: { id } });
    if (!t || t.status !== "moving") return;
    const left = (await prisma.profile.findMany({ where: { id: { in: t.profileIds }, userId: t.fromUserId, deletedAt: null }, select: { id: true } })).map((p) => p.id);

    // 1. cloud copies first: if one fails, nothing has changed owner yet
    const made: Awaited<ReturnType<typeof moveCopy>>[] = [];
    try {
      if (t.withData && left.length) {
        const [fromKey, toKey] = await Promise.all([workspaceKey(t.fromUserId), workspaceKey(t.toUserId)]);
        for (const snap of await newestCopies(t.fromUserId, left)) made.push(await moveCopy(snap, fromKey, toKey, t.toUserId, t.fromEmail));
      }
      // 2. owner change, all at once
      if (left.length) await changeOwner(t, left, made);
    } catch (err) {
      for (const m of made) await storage().remove(m.storageKey).catch(() => undefined);
      throw err;
    }

    // 3. the sender's copies of these profiles go (the move itself is done: a hiccup here only leaves files)
    await deleteOwnerSnapshots(t.fromUserId, t.profileIds).catch((err) => console.error("transfer cleanup failed:", (err as Error).message));
    await prisma.profileTransfer.update({ where: { id }, data: { status: "done", finishedAt: new Date(), error: "" } });

    const items = itemsOf(t);
    const count = items.length === 1 ? "a profile" : `${items.length} profiles`;
    const data = t.withData ? " with their browser data" : "";
    notify(t.toEmail, `${count[0].toUpperCase()}${count.slice(1)} moved to your account`, "Profiles received", `The profiles from ${t.fromEmail} are now in your DiceLogin account${data}.`, listLines(items));
    notify(t.fromEmail, `${t.toEmail} accepted your profiles`, "Transfer done", `The profiles are now in ${t.toEmail}'s account and no longer in yours.`, listLines(items));
  } catch (err) {
    console.error("profile transfer failed:", (err as Error).message);
    await prisma.profileTransfer
      .update({ where: { id }, data: { status: "failed", finishedAt: new Date(), error: "The move didn't finish. The profiles are still in the sender's account — they can send them again." } })
      .catch(() => undefined);
  } finally {
    running.delete(id);
  }
};

const changeOwner = async (t: { fromUserId: string; toUserId: string }, left: string[], made: Prisma.ProfileSnapshotCreateManyInput[]) =>
  prisma.$transaction(
    async (tx) => {
      // the recipient's next numbers, in the order the sender had them
      const counter = await tx.user.update({ where: { id: t.toUserId }, data: { profileCounter: { increment: left.length } }, select: { profileCounter: true } });
      const order = await tx.profile.findMany({ where: { id: { in: left } }, select: { id: true }, orderBy: { number: "asc" } });
      let n = counter.profileCounter - left.length;
      for (const p of order) {
        // the sender's group, saved backup proxies and PIN mean nothing in the other account
        await tx.profile.update({ where: { id: p.id }, data: { userId: t.toUserId, number: ++n, groupId: null, statusId: null, backupProxyIds: [], pinHash: null } });
      }
      await tx.proxy.updateMany({ where: { profileId: { in: left } }, data: { savedProxyId: null } });
      await tx.profileLock.deleteMany({ where: { profileId: { in: left } } });
      await tx.profileRevision.deleteMany({ where: { profileId: { in: left } } });
      await tx.task.updateMany({ where: { ownerId: t.fromUserId, profileId: { in: left }, status: "queued" }, data: { status: "cancelled", finishedAt: new Date() } });
      const schedules = await tx.schedule.findMany({ where: { ownerId: t.fromUserId, profileIds: { hasSome: left } }, select: { id: true, profileIds: true } });
      for (const s of schedules) await tx.schedule.update({ where: { id: s.id }, data: { profileIds: s.profileIds.filter((p) => !left.includes(p)) } });
      if (made.length) await tx.profileSnapshot.createMany({ data: made });
    },
    { timeout: 60_000 },
  );

/** Server start: finish moves a restart cut short; every hour, expire old offers */
export const startTransferSweeper = () => {
  void prisma.profileTransfer
    .findMany({ where: { status: "moving" }, select: { id: true } })
    .then((rows) => rows.forEach((r) => void runTransfer(r.id)))
    .catch((err) => console.error("transfer resume failed:", (err as Error).message));
  setInterval(() => void expireOld().catch(() => undefined), 60 * 60 * 1000).unref();
};
