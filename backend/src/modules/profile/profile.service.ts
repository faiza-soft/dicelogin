import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import { protectionData, protectionSwitched } from "./protection.js";
import { browserPrefsData } from "./browserPrefs.js";
import { withProfileRoom } from "../billing/billing.service.js";
import { deleteProfileSnapshots } from "../sync/sync.service.js";
import AppError from "../../shared/errors/AppError.js";
import { CreateProfileDto } from "./profile.types.js";
import { decryptSecret, encryptSecret } from "../../shared/utils/secretBox.js";
import { ownedBackupIds, savedProxyForProfile } from "../proxy/savedProxy.service.js";
import { findOwnedGroup } from "../group/group.service.js";
import { findOwnedStatus } from "./status.service.js";
import { parseCookies } from "./cookies.js";
import { DEFAULT_OS_VERSION, asEngine, asOs, buildUserAgent, engineVersion } from "./userAgent.js";
import { LOCK_TTL_MS, activeLock } from "./lock.service.js";
import { assertNotInTransfer } from "../transfer/transfer.guard.js";

// ─── Groups & Tags ───────────────────────────────────────────

const MAX_TAGS = 20;
const TAG_MAX_LENGTH = 30;

/** trim, ফাঁকা বাদ, বড়-ছোট হাতের অক্ষর আলাদা ধরে না (প্রথমটা থাকে) */
export const normalizeTags = (tags: unknown): string[] => {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    if (typeof raw !== "string") continue;
    const tag = raw.trim().replace(/\s+/g, " ").slice(0, TAG_MAX_LENGTH);
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  if (out.length > MAX_TAGS) throw new AppError(`A profile can have up to ${MAX_TAGS} tags.`, 400, "TOO_MANY_TAGS");
  return out;
};

/** নিজের group হলে id, না দিলে null */
const resolveGroupId = async (userId: string, groupId: unknown) => {
  if (typeof groupId !== "string" || !groupId) return null;
  await findOwnedGroup(userId, groupId);
  return groupId;
};

/**
 * Cookie — parse করে normalize করা JSON, encrypted। undefined = বদলায় না (পুরনো client)।
 * কিছুই পড়া না গেলে 400, যাতে ভুল paste নীরবে হারিয়ে না যায়।
 */
const cookieData = (dto: CreateProfileDto): string | null | undefined => {
  if (dto.cookie === undefined) return undefined;
  if (dto.cookie === null || !String(dto.cookie).trim()) return null;
  if (typeof dto.cookie !== "string" || dto.cookie.length > 900_000) {
    throw new AppError("The cookie list is too large.", 400, "INVALID_COOKIES");
  }
  const { cookies, errors } = parseCookies(dto.cookie);
  if (!cookies.length) throw new AppError(errors[0] ?? "No cookies found.", 400, "INVALID_COOKIES");
  return encryptSecret(JSON.stringify(cookies));
};

// ─── DTO → Prisma data (create ও update দুটোতেই ব্যবহার) ──────────────

/** OS, browser and user agent — what the caller leaves out (an API call may send only a name) is filled in */
const identityData = (dto: CreateProfileDto) => {
  const engine = asEngine(dto.browser?.type);
  const os = asOs(dto.os?.type);
  const ua = dto.userAgent?.trim();
  const fromUa = Number(ua?.match(/(?:Chrome|CriOS|Firefox|FxiOS)\/(\d+)/)?.[1]) || 0;
  // a version sent (even an older one) or the one in the sent user agent is kept; otherwise one the app ships
  const version = Number(dto.browser?.version) || fromUa || engineVersion(engine);
  return {
    browserType: engine,
    browserVersion: version,
    versionMode: dto.browser?.versionMode === "manual" ? "manual" : "auto",
    os,
    osVersion: String(dto.os?.version ?? DEFAULT_OS_VERSION[os]),
    userAgent: ua || buildUserAgent(engine, os, version),
  };
};

const scalarData = (dto: CreateProfileDto) => ({
  name: dto.name ?? "",
  remark: dto.remark ?? "",
  ...identityData(dto),
  clearOnClose: ["none", "cookies", "cache", "all"].includes(dto.clearOnClose ?? "") ? dto.clearOnClose! : "none",
  cloudSync: dto.cloudSync !== false,
});

const customProxyData = (dto: CreateProfileDto) =>
  dto.proxy && dto.proxy.type !== "no_proxy" && dto.proxy.host
    ? {
        setting: "custom",
        type: dto.proxy.type,
        host: dto.proxy.host ?? null,
        port: dto.proxy.port ?? null,
        username: dto.proxy.username ?? null,
        password: encryptSecret(dto.proxy.password),
        changeIpUrl: dto.proxy.changeIpUrl ?? null,
        ipChecker: dto.proxy.ipChecker ?? "ip-api",
        savedProxyId: null as string | null,
      }
    : null;

/** Proxies page-এর saved proxy বাছলে তার copy, নইলে form-এর custom proxy */
const proxyData = async (userId: string, dto: CreateProfileDto) =>
  dto.proxy?.setting === "saved" && dto.proxy.savedProxyId
    ? savedProxyForProfile(userId, dto.proxy.savedProxyId)
    : customProxyData(dto);

const platformsData = (dto: CreateProfileDto) =>
  (dto.platforms ?? []).map((p, idx) => ({
    platformKey: p.platformKey ?? "",
    username: p.username ?? "",
    password: encryptSecret(p.password) ?? "",
    twoFAKey: encryptSecret(p.tfaKey) ?? "",
    order: p.sortOrder ?? idx,
  }));

const tabsData = (dto: CreateProfileDto) =>
  (dto.tabs ?? []).map((tab, idx) =>
    typeof tab === "string" ? { url: tab, order: idx } : { url: tab.url, order: tab.sortOrder ?? idx },
  );

// New profile form যা পাঠায় (Privacy section) — বাকি fingerprint column DB default.
// timezone / location / language: "proxy" = proxy-র দেশ অনুযায়ী (launch-এর সময় desktop app মাপে)
const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

/** IANA timezone ("Europe/Berlin") কি না */
export const isTimeZone = (tz: unknown): tz is string => {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

const fingerprintData = (dto: CreateProfileDto) => {
  const fp = dto.fingerprint;
  if (!fp) return null;
  const timezone = pick(fp.timezone, ["proxy", "system", "custom"] as const, "proxy");
  if (timezone === "custom" && !isTimeZone(fp.timezoneCustom)) {
    throw new AppError("Choose a valid time zone.", 400, "INVALID_TIMEZONE");
  }
  return {
    webrtc: fp.webrtc ?? "protect",
    language: pick(fp.language, ["system", "custom", "proxy"] as const, "system"),
    customLanguage: fp.customLanguage ?? "",
    timezone,
    timezoneCustom: timezone === "custom" ? (fp.timezoneCustom as string) : null,
    location: pick(fp.location, ["proxy", "block", "system"] as const, "proxy"),
    ...hardwareData(fp),
  };
};

const RES_RE = /^(\d{3,5})x(\d{3,5})(@\d(\.\d{1,2})?)?$/;
const CORES = ["1", "2", "4", "6", "8", "10", "12", "16", "20", "24", "32"];

/** Screen, CPU, Do Not Track, camera / microphone, fonts (desktop app applies them) */
const hardwareData = (fp: NonNullable<CreateProfileDto["fingerprint"]>) => {
  const screen = pick(fp.screenResolution, ["real", "custom"] as const, "real");
  if (screen === "custom" && !RES_RE.test(fp.customResolutionValue ?? "")) {
    throw new AppError("Enter the screen size like 1920x1080.", 400, "INVALID_RESOLUTION");
  }
  const cpu = pick(fp.cpuMode, ["real", "custom"] as const, "real");
  if (cpu === "custom" && !CORES.includes(String(fp.cpuCore))) throw new AppError("Choose a number of CPU cores.", 400, "INVALID_CPU");
  return {
    screenResolution: screen,
    ...(screen === "custom" ? { customResolutionValue: fp.customResolutionValue! } : {}),
    cpuMode: cpu,
    ...(cpu === "custom" ? { cpuCore: String(fp.cpuCore) } : {}),
    doNotTrack: pick(fp.doNotTrack, ["default", "on", "off"] as const, "default"),
    mediaDeviceEnabled: fp.mediaDeviceEnabled !== false,
    fonts: pick(fp.fonts, ["real", "standard"] as const, "real"),
    mobileView: fp.mobileView !== false,
  };
};

type WithSecrets = {
  cookie: string | null;
  proxy: { password: string | null } | null;
  platforms: { password: string; twoFAKey: string }[];
};

/** Edit form ও browser launch-এর জন্য secret decrypt */
const withDecryptedSecrets = <T extends WithSecrets>(profile: T): T => ({
  ...profile,
  cookie: decryptSecret(profile.cookie),
  proxy: profile.proxy ? { ...profile.proxy, password: decryptSecret(profile.proxy.password) } : null,
  platforms: profile.platforms.map((p) => ({
    ...p,
    password: decryptSecret(p.password) ?? "",
    twoFAKey: decryptSecret(p.twoFAKey) ?? "",
  })),
});

const FULL_INCLUDE = { proxy: true, platforms: true, tabs: true, fingerprint: true } as const;

/** নিজের, মুছে-না-ফেলা profile — নইলে 404 */
const findOwned = async (userId: string, profileId: string) => {
  const profile = await prisma.profile.findFirst({ where: { id: profileId, userId, deletedAt: null } });
  if (!profile) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
  return profile;
};

/**
 * কোনো PC-তে খোলা (চালু lock) profile — মোছা যায় না। Browser এখন desktop app চালায়,
 * তাই "চালু কি না" জানা যায় lock থেকে (team-এ অন্য কারো PC-তেও)।
 */
const assertNoneOpen = async (ids: string[]) => {
  const open = await prisma.profileLock.findMany({
    where: { profileId: { in: ids }, heartbeatAt: { gte: new Date(Date.now() - LOCK_TTL_MS) } },
    select: { profileId: true, deviceName: true },
  });
  if (open.length) {
    throw new AppError(
      open.length === 1 ? `Close the browser first — it's open on ${open[0].deviceName}.` : "Close the open browsers before deleting.",
      409,
      "PROFILE_RUNNING",
      { running: open.map((o) => o.profileId) },
    );
  }
};

// ─── CRUD ────────────────────────────────────────────────────

/** Who makes a profile, and their own limit in the team (from the workspace) */
export type ProfileCreator = { userId?: string; profileLimit?: number | null };

const memberLimitError = (limit: number, made: number) =>
  new AppError(
    limit === 0
      ? "The team owner hasn't allowed you to make profiles in this team."
      : `You can make up to ${limit} profiles in this team, and you have ${made}. Ask the team owner for more.`,
    403,
    "MEMBER_PROFILE_LIMIT",
  );

/** Before making several at once: does a member's own limit leave room for `count` more? */
export const assertMemberRoom = async (ownerId: string, by: ProfileCreator, count: number) => {
  if (!by.userId || by.userId === ownerId || by.profileLimit === null || by.profileLimit === undefined) return;
  const made = await prisma.profile.count({ where: { userId: ownerId, createdById: by.userId, deletedAt: null } });
  if (made + count > by.profileLimit) throw memberLimitError(by.profileLimit, made);
};

export const createProfile = async (
  userId: string,
  dto: CreateProfileDto,
  opts: { quickDeviceId?: string; createdBy?: ProfileCreator } = {},
) => {
  const creator = opts.createdBy?.userId;
  const memberLimit = creator && creator !== userId ? (opts.createdBy?.profileLimit ?? null) : null;
  const proxy = await proxyData(userId, dto);
  const groupId = await resolveGroupId(userId, dto.groupId);
  const tags = normalizeTags(dto.tags);
  const cookie = cookieData(dto) ?? null;
  const platforms = platformsData(dto);
  const tabs = tabsData(dto);
  const fingerprint = fingerprintData(dto);
  const backupProxyIds = (await ownedBackupIds(userId, dto.backupProxyIds)) ?? [];

  // the counter goes up in one statement, so two profiles made at once never share a number
  return withProfileRoom(userId, async (tx, assertRoom) => {
    await assertRoom(1);
    // the owner may let a team member make only so many profiles (those in the trash don't count)
    if (memberLimit !== null) {
      const made = await tx.profile.count({ where: { userId, createdById: creator, deletedAt: null } });
      if (made >= memberLimit) throw memberLimitError(memberLimit, made);
    }
    // a quick profile is gone in a moment, so it doesn't use up a number
    const number = opts.quickDeviceId
      ? 0
      : (await tx.user.update({ where: { id: userId }, data: { profileCounter: { increment: 1 } }, select: { profileCounter: true } })).profileCounter;
    return tx.profile.create({
      data: {
        userId,
        number,
        quickDeviceId: opts.quickDeviceId ?? null,
        createdById: creator ?? null,
        ...scalarData(dto),
        ...browserPrefsData(dto.browserPrefs),
        ...protectionData(dto.protection),
        backupProxyIds,
        groupId,
        tags,
        cookie,
        proxy: proxy ? { create: proxy } : undefined,
        platforms: platforms.length ? { create: platforms } : undefined,
        tabs: tabs.length ? { create: tabs } : undefined,
        fingerprint: fingerprint ? { create: fingerprint } : undefined,
      },
      include: FULL_INCLUDE,
      omit: { cookie: true },
    });
  });
};

/** `viewerId`: whose stars to show */
export const getProfiles = async (userId: string, viewerId: string) => {
  // list response-এ password / 2FA key পাঠানো হয় না
  const rows = await prisma.profile.findMany({
    where: { userId, deletedAt: null },
    omit: { cookie: true, pinHash: false },
    include: {
      group: { select: { id: true, name: true, color: true } },
      status: { select: { id: true, name: true, color: true } },
      favorites: { where: { userId: viewerId }, select: { userId: true } },
      lock: true,
      proxy: { omit: { password: true } },
      platforms: { omit: { password: true, twoFAKey: true } },
      tabs: true,
      fingerprint: true,
    },
    orderBy: { createdAt: "desc" },
  });
  // শুধু চালু lock — কোন PC-তে খোলা ("Open on …")
  return rows.map(({ pinHash, favorites, quickDeviceId, ...p }) => ({ ...p, hasPin: !!pinHash, favorite: favorites.length > 0, quick: !!quickDeviceId, lock: activeLock(p.lock) }));
};

/** একটা profile (edit form-এর জন্য — নিজের profile, তাই secret সহ) */
export const getProfile = async (userId: string, profileId: string) => {
  await findOwned(userId, profileId);
  const profile = await prisma.profile.findUnique({
    where: { id: profileId },
    // the group name is shown on the browser's start page
    include: { ...FULL_INCLUDE, group: { select: { id: true, name: true, color: true } } },
    omit: { pinHash: false },
  });
  if (!profile) return null;
  const { pinHash, quickDeviceId, ...rest } = profile;
  return { ...withDecryptedSecrets(rest), hasPin: !!pinHash, quick: !!quickDeviceId };
};

/** পুরো profile replace — form যা পাঠায় সেটাই নতুন অবস্থা */
export const updateProfile = async (userId: string, profileId: string, dto: CreateProfileDto) => {
  await findOwned(userId, profileId);
  // the profile keeps its protection seed when its settings are saved again
  const previousProtection =
    dto.protection === undefined ? undefined : (await prisma.profile.findUnique({ where: { id: profileId }, select: { protection: true } }))?.protection;
  const protection = protectionData(dto.protection, previousProtection);

  const proxy = await proxyData(userId, dto);
  const groupId = await resolveGroupId(userId, dto.groupId);
  const tags = normalizeTags(dto.tags);
  const cookie = cookieData(dto);
  const platforms = platformsData(dto);
  const tabs = tabsData(dto);
  const fingerprint = fingerprintData(dto);
  const backups = await ownedBackupIds(userId, dto.backupProxyIds);

  const ops: Prisma.PrismaPromise<unknown>[] = [
    prisma.profile.update({
      where: { id: profileId },
      data: {
        ...scalarData(dto),
        ...browserPrefsData(dto.browserPrefs),
        ...protection,
        groupId,
        tags,
        ...(cookie === undefined ? {} : { cookie }),
        ...(backups === undefined ? {} : { backupProxyIds: backups }),
      },
    }),
    prisma.proxy.deleteMany({ where: { profileId } }),
    prisma.platform.deleteMany({ where: { profileId } }),
    prisma.profileTab.deleteMany({ where: { profileId } }),
  ];
  if (proxy) ops.push(prisma.proxy.create({ data: { ...proxy, profileId } }));
  if (platforms.length) ops.push(prisma.platform.createMany({ data: platforms.map((p) => ({ ...p, profileId })) }));
  if (tabs.length) ops.push(prisma.profileTab.createMany({ data: tabs.map((t) => ({ ...t, profileId })) }));
  if (fingerprint) {
    ops.push(
      prisma.fingerprint.upsert({
        where: { profileId },
        create: { ...fingerprint, profileId },
        update: fingerprint,
      }),
    );
  }

  await prisma.$transaction(ops);
  return prisma.profile.findUnique({ where: { id: profileId }, include: FULL_INCLUDE, omit: { cookie: true } });
};

/** Soft delete — Trash থেকে ফেরত আনা যায় */
export const deleteProfiles = async (userId: string, ids: string[]) => {
  const unique = [...new Set(ids)].filter((id) => typeof id === "string" && id);
  if (!unique.length || unique.length > 500) {
    throw new AppError("Choose between 1 and 500 profiles.", 400, "INVALID_SELECTION");
  }
  await assertNoneOpen(unique);
  await assertNotInTransfer(unique);
  const { count } = await prisma.profile.updateMany({
    where: { id: { in: unique }, userId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  return { deleted: count };
};

/**
 * অনেকগুলো profile একসাথে: group ও status বদলানো (null = নেই) ও tag যোগ / বাদ।
 * যে field পাঠানো হয়নি সেটা বদলায় না।
 */
export const bulkUpdateProfiles = async (
  userId: string,
  ids: string[],
  change: { groupId?: string | null; statusId?: string | null; addTags?: string[]; removeTags?: string[] },
) => {
  const unique = [...new Set(ids)].filter((id) => typeof id === "string" && id);
  if (!unique.length || unique.length > 500) {
    throw new AppError("Choose between 1 and 500 profiles.", 400, "INVALID_SELECTION");
  }
  const groupId = change.groupId === undefined ? undefined : await resolveGroupId(userId, change.groupId);
  const statusId = change.statusId ? (await findOwnedStatus(userId, change.statusId)).id : change.statusId;
  const add = normalizeTags(change.addTags ?? []);
  const remove = new Set(normalizeTags(change.removeTags ?? []).map((t) => t.toLowerCase()));

  const profiles = await prisma.profile.findMany({
    where: { id: { in: unique }, userId, deletedAt: null },
    select: { id: true, tags: true },
  });

  const ops = profiles.map((p) => {
    const data: Prisma.ProfileUncheckedUpdateInput = {};
    if (groupId !== undefined) data.groupId = groupId;
    if (statusId !== undefined) data.statusId = statusId;
    if (add.length || remove.size) {
      data.tags = normalizeTags([...p.tags.filter((t) => !remove.has(t.toLowerCase())), ...add]);
    }
    return prisma.profile.update({ where: { id: p.id }, data });
  });
  await prisma.$transaction(ops);
  return { updated: profiles.length };
};

/** User-এর সব tag ও কতগুলো profile-এ আছে (filter ও suggestion-এর জন্য) */
export const listTags = async (userId: string, groupIds: string[] | null = null) => {
  const rows = await prisma.profile.findMany({
    where: { userId, deletedAt: null, ...(groupIds ? { groupId: { in: groupIds } } : {}) },
    select: { tags: true },
  });
  const counts = new Map<string, { tag: string; count: number }>();
  for (const { tags } of rows) {
    for (const tag of tags) {
      const key = tag.toLowerCase();
      const entry = counts.get(key) ?? { tag, count: 0 };
      entry.count += 1;
      counts.set(key, entry);
    }
  }
  return [...counts.values()].sort((a, b) => a.tag.localeCompare(b.tag));
};

// ─── Trash ───────────────────────────────────────────────────

export const getTrash = async (userId: string) =>
  prisma.profile.findMany({
    where: { userId, deletedAt: { not: null } },
    select: {
      id: true,
      number: true,
      name: true,
      remark: true,
      browserType: true,
      browserVersion: true,
      os: true,
      deletedAt: true,
      createdAt: true,
    },
    orderBy: { deletedAt: "desc" },
  });

export const restoreProfiles = async (userId: string, ids: string[]) => {
  const unique = [...new Set(ids)].filter((id) => typeof id === "string" && id);
  if (!unique.length || unique.length > 500) {
    throw new AppError("Choose between 1 and 500 profiles.", 400, "INVALID_SELECTION");
  }
  const where: Prisma.ProfileWhereInput = { id: { in: unique }, userId, deletedAt: { not: null } };
  return withProfileRoom(userId, async (tx, assertRoom) => {
    await assertRoom(await tx.profile.count({ where }));
    // a member's own limit counts the profiles they made that come back from the trash
    const byCreator = await tx.profile.groupBy({ by: ["createdById"], where: { ...where, createdById: { not: null } }, _count: { _all: true } });
    const creators = byCreator.filter((c) => c.createdById && c.createdById !== userId);
    if (creators.length) {
      const limited = await tx.teamMember.findMany({
        where: { ownerId: userId, userId: { in: creators.map((c) => c.createdById!) }, profileLimit: { not: null } },
        select: { userId: true, email: true, profileLimit: true },
      });
      for (const m of limited) {
        const back = creators.find((c) => c.createdById === m.userId)!._count._all;
        const made = await tx.profile.count({ where: { userId, createdById: m.userId, deletedAt: null } });
        if (made + back > m.profileLimit!) {
          throw new AppError(
            `${m.email} may make up to ${m.profileLimit} profiles in this team and has ${made}, so ${back === 1 ? "this profile" : `these ${back} profiles`} can't come back. Raise their limit in Team first.`,
            403,
            "MEMBER_PROFILE_LIMIT",
          );
        }
      }
    }
    const { count } = await tx.profile.updateMany({ where, data: { deletedAt: null } });
    return { restored: count };
  });
};

/** Trash থেকে স্থায়ীভাবে মোছা — শুধু আগে soft-delete করা profile (cascade: proxy, platform, tab, fingerprint) */
export const purgeProfiles = async (userId: string, ids?: string[]) => {
  const where: Prisma.ProfileWhereInput = { userId, deletedAt: { not: null } };
  if (ids) {
    const unique = [...new Set(ids)].filter((id) => typeof id === "string" && id);
    if (!unique.length || unique.length > 500) {
      throw new AppError("Choose between 1 and 500 profiles.", 400, "INVALID_SELECTION");
    }
    where.id = { in: unique };
  }
  const doomed = await prisma.profile.findMany({ where, select: { id: true } });
  const { count } = await prisma.profile.deleteMany({ where: { id: { in: doomed.map((p) => p.id) } } });
  // their cloud backups go too
  await deleteProfileSnapshots(doomed.map((p) => p.id));
  // (ids: the desktop app deletes their browser data from its computer)
  return { purged: count, ids: doomed.map((p) => p.id) };
};

// ─── Browser ─────────────────────────────────────────────────

/** Desktop app নিজের PC-তে browser খুললে শুধু সময়টা লেখা হয় */
export const markProfileOpened = async (userId: string, profileId: string) => {
  await findOwned(userId, profileId);
  await prisma.profile.update({ where: { id: profileId }, data: { lastOpenedAt: new Date() } });
  return { success: true };
};

// ─── Bulk edit (many profiles, only the fields that are sent) ───────────────

export type BulkEdit = {
  remark?: { mode: "replace" | "append"; text: string };
  proxy?: { mode: "none" } | { mode: "saved"; savedProxyId: string };
  fingerprint?: {
    webrtc?: string;
    timezone?: string;
    timezoneCustom?: string | null;
    location?: string;
    language?: string;
    customLanguage?: string;
  };
  tabs?: { mode: "append" | "replace"; urls: string[] };
  clearOnClose?: "none" | "cookies" | "cache" | "all";
  cloudSync?: boolean;
  /** extra protection on (DiceCore profiles only) or off; each profile keeps its own choices */
  protection?: boolean;
};

export const bulkEditProfiles = async (userId: string, ids: string[], edit: BulkEdit) => {
  const unique = [...new Set(ids)].filter((id) => typeof id === "string" && id);
  if (!unique.length || unique.length > 500) {
    throw new AppError("Choose between 1 and 500 profiles.", 400, "INVALID_SELECTION");
  }
  const profiles = await prisma.profile.findMany({
    where: { id: { in: unique }, userId, deletedAt: null },
    select: { id: true, remark: true, browserType: true, protection: true, tabs: { select: { url: true, order: true } } },
  });

  // validate once
  const fp = edit.fingerprint;
  const fpData: Prisma.FingerprintUpdateInput = {};
  if (fp) {
    if (fp.webrtc !== undefined) fpData.webrtc = pick(fp.webrtc, ["protect", "public_only", "default"] as const, "protect");
    if (fp.location !== undefined) fpData.location = pick(fp.location, ["proxy", "block", "system"] as const, "proxy");
    if (fp.language !== undefined) {
      fpData.language = pick(fp.language, ["system", "custom", "proxy"] as const, "system");
      fpData.customLanguage = fpData.language === "custom" ? String(fp.customLanguage ?? "") : "";
    }
    if (fp.timezone !== undefined) {
      const tz = pick(fp.timezone, ["proxy", "system", "custom"] as const, "proxy");
      if (tz === "custom" && !isTimeZone(fp.timezoneCustom)) throw new AppError("Choose a valid time zone.", 400, "INVALID_TIMEZONE");
      fpData.timezone = tz;
      fpData.timezoneCustom = tz === "custom" ? (fp.timezoneCustom as string) : null;
    }
  }
  const saved =
    edit.proxy?.mode === "saved" ? await savedProxyForProfile(userId, edit.proxy.savedProxyId) : null;
  const urls = (edit.tabs?.urls ?? []).filter((u) => /^https?:\/\/\S+$/i.test(u)).slice(0, 50);

  const ops: Prisma.PrismaPromise<unknown>[] = [];
  for (const p of profiles) {
    if (edit.cloudSync !== undefined) ops.push(prisma.profile.update({ where: { id: p.id }, data: { cloudSync: edit.cloudSync } }));
    if (edit.protection !== undefined && (p.browserType === "chromium" || !edit.protection)) {
      const data = protectionSwitched(p.protection, edit.protection);
      if (data) ops.push(prisma.profile.update({ where: { id: p.id }, data }));
    }
    if (edit.clearOnClose) ops.push(prisma.profile.update({ where: { id: p.id }, data: { clearOnClose: edit.clearOnClose } }));
    if (edit.remark) {
      const text = edit.remark.mode === "append" && p.remark ? `${p.remark}\n${edit.remark.text}` : edit.remark.text;
      ops.push(prisma.profile.update({ where: { id: p.id }, data: { remark: text.slice(0, 2000) } }));
    }
    if (edit.proxy) {
      ops.push(prisma.proxy.deleteMany({ where: { profileId: p.id } }));
      if (saved) ops.push(prisma.proxy.create({ data: { ...saved, profileId: p.id } }));
    }
    if (Object.keys(fpData).length) {
      ops.push(
        prisma.fingerprint.upsert({
          where: { profileId: p.id },
          create: { ...(fpData as Prisma.FingerprintCreateWithoutProfileInput), profileId: p.id } as Prisma.FingerprintUncheckedCreateInput,
          update: fpData,
        }),
      );
    }
    if (edit.tabs) {
      const start = edit.tabs.mode === "append" ? p.tabs.length : 0;
      if (edit.tabs.mode === "replace") ops.push(prisma.profileTab.deleteMany({ where: { profileId: p.id } }));
      if (urls.length) {
        ops.push(prisma.profileTab.createMany({ data: urls.map((url, i) => ({ profileId: p.id, url, order: start + i })) }));
      }
    }
  }
  if (ops.length) await prisma.$transaction(ops);
  return { updated: profiles.length };
};
