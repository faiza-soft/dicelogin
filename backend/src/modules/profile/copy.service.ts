import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import { protectionForCopy } from "./protection.js";
import AppError from "../../shared/errors/AppError.js";
import { assertGroupAllowed, type Workspace } from "../../middlewares/workspace.js";
import { assertProfileRoom } from "../billing/billing.service.js";
import { parseProxyList } from "../proxy/savedProxy.parse.js";
import { assertMemberRoom, createProfile, getProfile } from "./profile.service.js";
import type { CreateProfileDto } from "./profile.types.js";

// Profiles made from other profiles: duplicate, templates and creating many at once.
// Everything goes through createProfile, so validation, encryption and plan limits are the same.

type FullProfile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

const MAX_BATCH = 500;
const MAX_CLONES = 50;

/** A stored profile → the settings a new profile is created from */
export const profileToDto = (p: FullProfile, opts: { withCookies?: boolean; withSecrets?: boolean } = {}): CreateProfileDto => {
  const fp = p.fingerprint;
  const proxy = p.proxy;
  return {
    name: p.name,
    remark: p.remark,
    groupId: p.groupId,
    tags: p.tags,
    os: { type: p.os, version: p.osVersion },
    browser: { type: p.browserType, version: p.browserVersion, versionMode: p.versionMode },
    userAgent: p.userAgent,
    clearOnClose: p.clearOnClose,
    cloudSync: p.cloudSync,
    backupProxyIds: p.backupProxyIds,
    browserPrefs: (p.browserPrefs as Record<string, unknown> | null) ?? undefined,
    // a copy gets its own seed, so two profiles never share these values
    protection: protectionForCopy(p.protection),
    cookie: opts.withCookies && p.cookie ? p.cookie : undefined,
    proxy: !proxy
      ? null
      : proxy.savedProxyId
        ? { setting: "saved", type: proxy.type, savedProxyId: proxy.savedProxyId }
        : opts.withSecrets === false
          ? null
          : {
              setting: "custom",
              type: proxy.type,
              host: proxy.host ?? undefined,
              port: proxy.port ?? undefined,
              username: proxy.username ?? undefined,
              password: proxy.password ?? undefined,
              changeIpUrl: proxy.changeIpUrl ?? undefined,
              ipChecker: proxy.ipChecker ?? undefined,
            },
    platforms: [...p.platforms]
      .sort((a, b) => a.order - b.order)
      .map((a, i) =>
        opts.withSecrets === false
          ? { platformKey: a.platformKey, sortOrder: i }
          : { platformKey: a.platformKey, username: a.username, password: a.password, tfaKey: a.twoFAKey, sortOrder: i },
      ),
    tabs: [...p.tabs].sort((a, b) => a.order - b.order).map((t, i) => ({ url: t.url, sortOrder: i })),
    fingerprint: fp
      ? {
          webrtc: fp.webrtc,
          language: fp.language,
          customLanguage: fp.customLanguage,
          timezone: fp.timezone,
          timezoneCustom: fp.timezoneCustom ?? undefined,
          location: fp.location,
          screenResolution: fp.screenResolution,
          customResolutionValue: fp.customResolutionValue,
          cpuMode: fp.cpuMode,
          cpuCore: fp.cpuCore,
          doNotTrack: fp.doNotTrack,
          mediaDeviceEnabled: fp.mediaDeviceEnabled,
          fonts: fp.fonts,
          mobileView: fp.mobileView,
        }
      : null,
  };
};

/**
 * PATCH: what was sent, on top of the profile as it is — a field left out stays as it was.
 * `fingerprint` is merged field by field; `os`, `browser`, `proxy`, `tabs`, `platforms` are replaced whole.
 * A new system or browser without a user agent gets a matching one (the old one would not match).
 */
export const mergeProfileDto = (current: FullProfile, patch: CreateProfileDto): CreateProfileDto => {
  const base = profileToDto(current);
  // left out → the server keeps the protection seed, the cookies and the backups as they are
  delete base.protection;
  delete base.cookie;
  delete base.backupProxyIds;
  if ((patch.os !== undefined || patch.browser !== undefined) && patch.userAgent === undefined) delete base.userAgent;
  const merged: CreateProfileDto = { ...base, ...patch };
  if (patch.fingerprint && base.fingerprint) merged.fingerprint = { ...base.fingerprint, ...patch.fingerprint };
  return merged;
};

/** "Shop {n}" → "Shop 7"; "{name}" = the source name. No placeholder → " 7" is added. */
export const nameFor = (pattern: string, n: number, sourceName: string, width: number) => {
  const num = String(n).padStart(width, "0");
  const base = pattern.trim() || "Profile {n}";
  const out = base.replace(/\{name\}/gi, sourceName).replace(/\{n\}/gi, num);
  return (/\{n\}/i.test(base) ? out : `${out} ${num}`).slice(0, 100);
};

// ─── Duplicate ───────────────────────────────────────────────

export const cloneProfile = async (
  ws: Workspace,
  id: string,
  input: { count?: number; withCookies?: boolean; namePattern?: string },
) => {
  const count = Math.min(Math.max(Math.trunc(input.count ?? 1), 1), MAX_CLONES);
  const source = await getProfile(ws.ownerId, id);
  if (!source) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
  assertGroupAllowed(ws, source.groupId);
  await assertProfileRoom(ws.ownerId, count);
  await assertMemberRoom(ws.ownerId, ws, count);

  const base = profileToDto(source, { withCookies: input.withCookies === true });
  const sourceName = source.name || "Untitled profile";
  const created = [];
  for (let i = 1; i <= count; i++) {
    const name = input.namePattern
      ? nameFor(input.namePattern, i, sourceName, String(count).length)
      : count === 1
        ? `${sourceName} (copy)`
        : `${sourceName} (copy ${i})`;
    const p = await createProfile(ws.ownerId, { ...base, name: name.slice(0, 100) }, { createdBy: ws });
    created.push({ id: p.id, name: p.name });
  }
  return created;
};

// ─── Templates ───────────────────────────────────────────────

/** What a template keeps: no cookies, no account passwords, no custom-proxy passwords */
const templateSettings = (dto: CreateProfileDto) => {
  const { name: _name, cookie: _cookie, ...rest } = dto;
  return {
    ...rest,
    proxy: dto.proxy?.setting === "saved" ? dto.proxy : null,
    platforms: (dto.platforms ?? []).map((p, i) => ({ platformKey: p.platformKey, sortOrder: i })),
  };
};

const templateSelect = { id: true, name: true, settings: true, createdBy: true, createdAt: true, updatedAt: true } as const;

export const listTemplates = (ownerId: string) =>
  prisma.profileTemplate.findMany({ where: { ownerId }, select: templateSelect, orderBy: { name: "asc" } });

const uniqueName = (err: unknown): never => {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    throw new AppError("A template with this name already exists.", 409, "TEMPLATE_NAME_TAKEN");
  }
  throw err;
};

export const createTemplate = async (
  ws: Workspace,
  input: { name: string; profileId?: string; settings?: CreateProfileDto },
  by: string,
) => {
  let dto = input.settings;
  if (input.profileId) {
    const p = await getProfile(ws.ownerId, input.profileId);
    if (!p) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
    assertGroupAllowed(ws, p.groupId);
    dto = profileToDto(p, { withSecrets: false });
  }
  if (!dto?.os || !dto.browser) throw new AppError("Choose a profile or settings for the template.", 400, "INVALID_TEMPLATE");
  const count = await prisma.profileTemplate.count({ where: { ownerId: ws.ownerId } });
  if (count >= 200) throw new AppError("You can keep up to 200 templates.", 400, "TEMPLATE_LIMIT");
  return prisma.profileTemplate
    .create({
      data: { ownerId: ws.ownerId, name: input.name, settings: templateSettings(dto) as Prisma.InputJsonValue, createdBy: by },
      select: templateSelect,
    })
    .catch(uniqueName);
};

export const renameTemplate = async (ownerId: string, id: string, name: string) => {
  const t = await prisma.profileTemplate.findFirst({ where: { id, ownerId } });
  if (!t) throw new AppError("Template not found", 404, "TEMPLATE_NOT_FOUND");
  return prisma.profileTemplate.update({ where: { id }, data: { name }, select: templateSelect }).catch(uniqueName);
};

export const deleteTemplate = async (ownerId: string, id: string) => {
  const { count } = await prisma.profileTemplate.deleteMany({ where: { id, ownerId } });
  if (!count) throw new AppError("Template not found", 404, "TEMPLATE_NOT_FOUND");
};

const templateDto = async (ownerId: string, id: string) => {
  const t = await prisma.profileTemplate.findFirst({ where: { id, ownerId } });
  if (!t) throw new AppError("Template not found", 404, "TEMPLATE_NOT_FOUND");
  return t.settings as unknown as CreateProfileDto;
};

// ─── Create many ─────────────────────────────────────────────

export type BulkCreateInput = {
  templateId?: string;
  settings?: CreateProfileDto;
  count: number;
  namePattern: string;
  /** none = no proxy; base = the settings' proxy; saved = these saved proxies in turn; list = pasted proxies in turn */
  proxies: { mode: "none" | "base" | "saved" | "list"; savedProxyIds?: string[]; list?: string };
  groupId?: string | null;
};

export const bulkCreate = async (ws: Workspace, input: BulkCreateInput) => {
  const count = Math.trunc(input.count);
  if (!(count >= 1 && count <= MAX_BATCH)) throw new AppError(`Create between 1 and ${MAX_BATCH} profiles at a time.`, 400, "INVALID_COUNT");

  const base = input.templateId ? await templateDto(ws.ownerId, input.templateId) : input.settings;
  if (!base) throw new AppError("Choose a template or settings.", 400, "INVALID_TEMPLATE");
  const groupId = input.groupId !== undefined ? input.groupId : (base.groupId ?? null);
  assertGroupAllowed(ws, groupId);

  // proxies to hand out, one per profile, in turn
  let proxies: CreateProfileDto["proxy"][] = [];
  if (input.proxies.mode === "saved") {
    const ids = [...new Set(input.proxies.savedProxyIds ?? [])];
    const owned = await prisma.savedProxy.findMany({ where: { id: { in: ids }, userId: ws.ownerId }, select: { id: true, type: true } });
    if (!owned.length) throw new AppError("Choose at least one saved proxy.", 400, "NO_PROXIES");
    const byId = new Map(owned.map((p) => [p.id, p]));
    proxies = ids.filter((id) => byId.has(id)).map((id) => ({ setting: "saved", type: byId.get(id)!.type, savedProxyId: id }));
  } else if (input.proxies.mode === "list") {
    const { proxies: parsed, errors } = parseProxyList(input.proxies.list ?? "");
    if (!parsed.length) throw new AppError(errors[0]?.reason ?? "No proxies found in the list.", 400, "NO_PROXIES");
    proxies = parsed.map((p) => ({
      setting: "custom",
      type: p.type,
      host: p.host,
      port: p.port,
      username: p.username ?? undefined,
      password: p.password ?? undefined,
    }));
  }

  await assertProfileRoom(ws.ownerId, count);
  await assertMemberRoom(ws.ownerId, ws, count);

  const width = String(count).length;
  const created: { id: string; name: string }[] = [];
  const failed: { n: number; reason: string }[] = [];
  for (let i = 1; i <= count; i++) {
    const proxy =
      input.proxies.mode === "none" ? null : input.proxies.mode === "base" ? (base.proxy ?? null) : proxies[(i - 1) % proxies.length];
    try {
      const p = await createProfile(ws.ownerId, {
        ...base,
        name: nameFor(input.namePattern, i, base.name ?? "Profile", width),
        groupId,
        cookie: undefined,
        proxy,
      }, { createdBy: ws });
      created.push({ id: p.id, name: p.name });
    } catch (err) {
      failed.push({ n: i, reason: (err as Error).message });
      if (err instanceof AppError && (err.code === "PLAN_LIMIT_PROFILES" || err.code === "MEMBER_PROFILE_LIMIT")) break;
    }
  }
  return { created, failed };
};
