import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import type { Request } from "express";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { CAN_MANAGE, type Workspace } from "../../middlewares/workspace.js";

// Profile PIN — asked before a profile opens or its cookies / passwords are read.
// A guard for teams (who may open what), not encryption: the data itself stays as it was.
// After the right PIN the app gets an unlock token for that profile (8 hours, this person only),
// sent back in the X-Profile-Unlock header.

const PIN_RE = /^\d{4,8}$/;
const UNLOCK_TTL = "8h";
const MAX_WRONG = 5;
const WRONG_LOCK_MS = 15 * 60 * 1000;

const unlockSecret = () => `${process.env.JWT_SECRET!}:profile-unlock`;

// wrong PINs per person + profile (one server; resets on restart, which is fine)
const wrong = new Map<string, { count: number; until: number }>();

type UnlockToken = { p: string; u: string; purpose: "unlock" };

const pinHashOf = async (ownerId: string, profileId: string) => {
  const row = await prisma.profile.findFirst({
    where: { id: profileId, userId: ownerId, deletedAt: null },
    select: { id: true, pinHash: true },
  });
  if (!row) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
  return row.pinHash;
};

export const assertPinFormat = (pin: unknown): string => {
  if (typeof pin !== "string" || !PIN_RE.test(pin)) throw new AppError("Use 4 to 8 digits for the PIN.", 400, "INVALID_PIN");
  return pin;
};

/**
 * Set, change or remove a profile's PIN (pin: null removes it).
 * Adding one needs edit rights; changing or removing an existing one needs the current PIN,
 * except for the workspace owner and admins (they can reset a forgotten PIN).
 */
export const setProfilePin = async (ws: Workspace, profileId: string, pin: unknown, currentPin: unknown) => {
  const existing = await pinHashOf(ws.ownerId, profileId);
  if (existing && !CAN_MANAGE.includes(ws.role)) {
    if (typeof currentPin !== "string" || !(await bcrypt.compare(currentPin, existing))) {
      throw new AppError("Enter the profile's current PIN, or ask the workspace owner to reset it.", 403, "WRONG_PIN");
    }
  }
  const pinHash = pin === null ? null : await bcrypt.hash(assertPinFormat(pin), 10);
  await prisma.profile.update({ where: { id: profileId }, data: { pinHash } });
  return { hasPin: !!pinHash };
};

/** Check a PIN; the right one returns an unlock token */
export const unlockProfile = async (ws: Workspace, userId: string, profileId: string, pin: unknown) => {
  const hash = await pinHashOf(ws.ownerId, profileId);
  if (!hash) return { token: null };
  const key = `${userId}:${profileId}`;
  const w = wrong.get(key);
  if (w && w.until > Date.now()) {
    throw new AppError("Too many wrong PINs. Try again in 15 minutes.", 429, "PIN_LOCKED");
  }
  if (typeof pin !== "string" || !(await bcrypt.compare(pin, hash))) {
    const count = (w?.count ?? 0) + 1;
    wrong.set(key, { count: count >= MAX_WRONG ? 0 : count, until: count >= MAX_WRONG ? Date.now() + WRONG_LOCK_MS : 0 });
    throw new AppError("That PIN isn't right.", 403, "WRONG_PIN");
  }
  wrong.delete(key);
  const token = jwt.sign({ p: profileId, u: userId, purpose: "unlock" } satisfies UnlockToken, unlockSecret(), { expiresIn: UNLOCK_TTL });
  return { token };
};

/** Profiles (of these ids) that have a PIN and weren't unlocked by this person */
export const lockedProfiles = async (req: Request, ownerId: string, ids: string[]) => {
  const withPin = await prisma.profile.findMany({
    where: { id: { in: ids }, userId: ownerId, pinHash: { not: null } },
    select: { id: true },
  });
  if (!withPin.length) return [];
  const header = req.get("x-profile-unlock") ?? "";
  const unlocked = new Set<string>();
  for (const t of header.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 500)) {
    try {
      const d = jwt.verify(t, unlockSecret()) as UnlockToken;
      if (d.purpose === "unlock" && d.u === req.user!.id) unlocked.add(d.p);
    } catch {
      /* expired or not ours */
    }
  }
  return withPin.map((p) => p.id).filter((id) => !unlocked.has(id));
};

/** 423 when a profile with a PIN wasn't unlocked — the app asks for the PIN and tries again */
export const assertUnlocked = async (req: Request, ownerId: string, ids: string[]) => {
  const locked = await lockedProfiles(req, ownerId, ids);
  if (locked.length) {
    throw new AppError(
      locked.length === 1 ? "This profile is protected with a PIN." : `${locked.length} profiles are protected with a PIN.`,
      423,
      "PIN_REQUIRED",
      { profileIds: locked },
    );
  }
};
