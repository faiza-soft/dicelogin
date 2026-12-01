import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { decryptSecret, encryptSecret } from "../../shared/utils/secretBox.js";
import { profileToDto } from "./copy.service.js";
import { getProfile, updateProfile } from "./profile.service.js";
import type { CreateProfileDto } from "./profile.types.js";

// Settings history: before every change, the profile's settings are saved (encrypted — they hold
// account and proxy passwords). Restore = put those settings back. Cookies are never part of it.

const KEEP = 50;

const LABEL: Record<string, string> = {
  name: "Name",
  remark: "Notes",
  groupId: "Group",
  tags: "Tags",
  os: "Operating system",
  browser: "Browser",
  userAgent: "User-agent",
  proxy: "Proxy",
  platforms: "Accounts",
  tabs: "Start pages",
  fingerprint: "Privacy",
  clearOnClose: "When closed",
  cloudSync: "Cloud sync",
};

const read = (enc: string) => JSON.parse(decryptSecret(enc) ?? "{}") as CreateProfileDto;

/** Which settings differ between two versions (labels for people) */
export const changedFields = (a: CreateProfileDto, b: CreateProfileDto) =>
  Object.keys(LABEL).filter((k) => JSON.stringify(a[k as keyof CreateProfileDto] ?? null) !== JSON.stringify(b[k as keyof CreateProfileDto] ?? null)).map((k) => LABEL[k]);

/** Save the current settings before they change */
export const recordRevision = async (ownerId: string, profileId: string, by: string) => {
  const current = await getProfile(ownerId, profileId);
  if (!current) return;
  const dto = profileToDto(current);
  delete dto.cookie;
  await prisma.profileRevision.create({ data: { profileId, ownerId, settings: encryptSecret(JSON.stringify(dto))!, changedBy: by } });
  const old = await prisma.profileRevision.findMany({
    where: { profileId },
    orderBy: { createdAt: "desc" },
    skip: KEEP,
    select: { id: true },
  });
  if (old.length) await prisma.profileRevision.deleteMany({ where: { id: { in: old.map((r) => r.id) } } });
};

/** Newest first; each entry says what changed from it to the next version (or to now) */
export const listRevisions = async (ownerId: string, profileId: string) => {
  const current = await getProfile(ownerId, profileId);
  if (!current) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
  const rows = await prisma.profileRevision.findMany({ where: { profileId, ownerId }, orderBy: { createdAt: "desc" }, take: KEEP });
  let after = profileToDto(current);
  return rows.map((r) => {
    const before = read(r.settings);
    const entry = { id: r.id, changedBy: r.changedBy, createdAt: r.createdAt, changed: changedFields(before, after), name: before.name ?? "" };
    after = before;
    return entry;
  });
};

export const restoreRevision = async (ownerId: string, profileId: string, id: string, by: string) => {
  const r = await prisma.profileRevision.findFirst({ where: { id, profileId, ownerId } });
  if (!r) throw new AppError("That version was not found.", 404, "REVISION_NOT_FOUND");
  const dto = read(r.settings);
  delete dto.cookie; // keep today's cookies
  await recordRevision(ownerId, profileId, by);
  return updateProfile(ownerId, profileId, dto);
};
