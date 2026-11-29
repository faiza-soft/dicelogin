import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { CreateProfileDto } from "./profile.types.js";
import { launchBrowser, closeBrowser, isBrowserOpen } from "./browser.service.js";
import { decryptSecret, encryptSecret } from "../../shared/utils/secretBox.js";
import { savedProxyForProfile } from "../proxy/savedProxy.service.js";

// ─── DTO → Prisma data (create ও update দুটোতেই ব্যবহার) ──────────────

const scalarData = (dto: CreateProfileDto) => ({
  name: dto.name ?? "",
  remark: dto.remark ?? "",
  cookie: dto.cookie ?? null,
  browserType: dto.browser?.type ?? "chromium",
  browserVersion: dto.browser?.version ?? 146,
  versionMode: dto.browser?.versionMode ?? "auto",
  os: dto.os?.type ?? "windows",
  osVersion: String(dto.os?.version ?? "11"),
  userAgent: dto.userAgent ?? "",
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

// New profile form যা পাঠায় (Privacy section) — বাকি fingerprint column DB default
const fingerprintData = (dto: CreateProfileDto) =>
  dto.fingerprint
    ? {
        webrtc: dto.fingerprint.webrtc ?? "protect",
        language: dto.fingerprint.language ?? "system",
        customLanguage: dto.fingerprint.customLanguage ?? "",
      }
    : null;

type WithSecrets = {
  proxy: { password: string | null } | null;
  platforms: { password: string; twoFAKey: string }[];
};

/** Edit form ও browser launch-এর জন্য secret decrypt */
const withDecryptedSecrets = <T extends WithSecrets>(profile: T): T => ({
  ...profile,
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

const assertNotRunning = (profileId: string) => {
  if (isBrowserOpen(profileId)) {
    throw new AppError("Close the browser before changing this profile.", 409, "PROFILE_RUNNING");
  }
};

// ─── CRUD ────────────────────────────────────────────────────

export const createProfile = async (userId: string, dto: CreateProfileDto) => {
  const proxy = await proxyData(userId, dto);
  const platforms = platformsData(dto);
  const tabs = tabsData(dto);
  const fingerprint = fingerprintData(dto);

  return prisma.profile.create({
    data: {
      userId,
      ...scalarData(dto),
      proxy: proxy ? { create: proxy } : undefined,
      platforms: platforms.length ? { create: platforms } : undefined,
      tabs: tabs.length ? { create: tabs } : undefined,
      fingerprint: fingerprint ? { create: fingerprint } : undefined,
    },
    include: FULL_INCLUDE,
  });
};

export const getProfiles = async (userId: string) => {
  // list response-এ password / 2FA key পাঠানো হয় না
  return prisma.profile.findMany({
    where: { userId, deletedAt: null },
    include: {
      proxy: { omit: { password: true } },
      platforms: { omit: { password: true, twoFAKey: true } },
      tabs: true,
      fingerprint: true,
    },
    orderBy: { createdAt: "desc" },
  });
};

/** একটা profile (edit form-এর জন্য — নিজের profile, তাই secret সহ) */
export const getProfile = async (userId: string, profileId: string) => {
  await findOwned(userId, profileId);
  const profile = await prisma.profile.findUnique({ where: { id: profileId }, include: FULL_INCLUDE });
  return profile && withDecryptedSecrets(profile);
};

/** পুরো profile replace — form যা পাঠায় সেটাই নতুন অবস্থা */
export const updateProfile = async (userId: string, profileId: string, dto: CreateProfileDto) => {
  await findOwned(userId, profileId);
  assertNotRunning(profileId);

  const proxy = await proxyData(userId, dto);
  const platforms = platformsData(dto);
  const tabs = tabsData(dto);
  const fingerprint = fingerprintData(dto);

  const ops: Prisma.PrismaPromise<unknown>[] = [
    prisma.profile.update({ where: { id: profileId }, data: scalarData(dto) }),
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
  return prisma.profile.findUnique({ where: { id: profileId }, include: FULL_INCLUDE });
};

/** Soft delete — Trash থেকে ফেরত আনা যায় */
export const deleteProfiles = async (userId: string, ids: string[]) => {
  const unique = [...new Set(ids)].filter((id) => typeof id === "string" && id);
  if (!unique.length || unique.length > 500) {
    throw new AppError("Choose between 1 and 500 profiles.", 400, "INVALID_SELECTION");
  }
  const running = unique.filter(isBrowserOpen);
  if (running.length) {
    throw new AppError("Close running browsers before deleting.", 409, "PROFILE_RUNNING", { running });
  }
  const { count } = await prisma.profile.updateMany({
    where: { id: { in: unique }, userId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  return { deleted: count };
};

// ─── Trash ───────────────────────────────────────────────────

export const getTrash = async (userId: string) =>
  prisma.profile.findMany({
    where: { userId, deletedAt: { not: null } },
    select: {
      id: true,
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
  const { count } = await prisma.profile.updateMany({
    where: { id: { in: unique }, userId, deletedAt: { not: null } },
    data: { deletedAt: null },
  });
  return { restored: count };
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
  const { count } = await prisma.profile.deleteMany({ where });
  return { purged: count };
};

// ─── Browser ─────────────────────────────────────────────────

/** Desktop app নিজের PC-তে browser খুললে শুধু সময়টা লেখা হয় */
export const markProfileOpened = async (userId: string, profileId: string) => {
  await findOwned(userId, profileId);
  await prisma.profile.update({ where: { id: profileId }, data: { lastOpenedAt: new Date() } });
  return { success: true };
};

export const openBrowserProfile = async (userId: string, profileId: string) => {
  const profile = await prisma.profile.findFirst({
    where: { id: profileId, userId, deletedAt: null },
    include: FULL_INCLUDE,
  });

  if (!profile) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
  if (isBrowserOpen(profileId)) throw new AppError("Browser already open for this profile", 409, "PROFILE_RUNNING");

  await launchBrowser(withDecryptedSecrets(profile));
  await prisma.profile.update({ where: { id: profileId }, data: { lastOpenedAt: new Date() } });
  return { success: true };
};

export const closeBrowserProfile = async (userId: string, profileId: string) => {
  await findOwned(userId, profileId);
  if (!isBrowserOpen(profileId)) throw new AppError("Browser is not open", 409, "PROFILE_NOT_RUNNING");

  await closeBrowser(profileId);
  return { success: true };
};
