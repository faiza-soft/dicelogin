import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { decryptSecret, encryptSecret } from "../../shared/utils/secretBox.js";
import { checkProxyService } from "./proxy.service.js";
import { parseProxyList, type SavedProxyType } from "./savedProxy.parse.js";

export type SavedProxyInput = {
  name?: string;
  type: SavedProxyType;
  host: string;
  port: number;
  username?: string | null;
  password?: string | null;
  changeIpUrl?: string | null;
  remark?: string;
};

const MAX_PROXIES = 5000;
const MAX_BATCH = 500;

const uniqueIds = (list: string[], max = MAX_BATCH) => {
  const unique = [...new Set(list)].filter((id) => typeof id === "string" && id);
  if (!unique.length || unique.length > max) {
    throw new AppError(`Choose between 1 and ${max} items.`, 400, "INVALID_SELECTION");
  }
  return unique;
};

const findOwned = async (userId: string, id: string) => {
  const proxy = await prisma.savedProxy.findFirst({ where: { id, userId } });
  if (!proxy) throw new AppError("Proxy not found", 404, "PROXY_NOT_FOUND");
  return proxy;
};

const assertRoom = async (userId: string, adding: number) => {
  const count = await prisma.savedProxy.count({ where: { userId } });
  if (count + adding > MAX_PROXIES) {
    throw new AppError(`You can keep up to ${MAX_PROXIES} proxies.`, 400, "PROXY_LIMIT");
  }
};

type Connection = {
  type: string;
  host: string;
  port: number;
  username: string | null;
  password: string | null;
  changeIpUrl: string | null;
};

/** Profile-এর Proxy row-তে যা copy হয় (password আগে থেকেই encrypted) */
const connectionFields = (p: Connection) => ({
  type: p.type,
  host: p.host,
  port: p.port,
  username: p.username,
  password: p.password,
  changeIpUrl: p.changeIpUrl,
});

const inputData = (input: SavedProxyInput) => ({
  name: input.name ?? "",
  type: input.type,
  host: input.host,
  port: input.port,
  username: input.username || null,
  password: encryptSecret(input.password || null),
  changeIpUrl: input.changeIpUrl || null,
  remark: input.remark ?? "",
});

const CLEAR_CHECK = {
  checkedAt: null,
  checkStatus: null,
  checkIp: null,
  checkCountry: null,
  checkCity: null,
  checkError: null,
};

// ─── List / CRUD ─────────────────────────────────────────────

export const listSavedProxies = async (userId: string) => {
  const rows = await prisma.savedProxy.findMany({
    where: { userId },
    include: { _count: { select: { profileProxies: { where: { profile: { deletedAt: null } } } } } },
    orderBy: { createdAt: "desc" },
  });
  // password পাঠানো হয় না — শুধু আছে কি না
  return rows.map(({ _count, password, ...p }) => ({
    ...p,
    hasPassword: !!password,
    profileCount: _count.profileProxies,
  }));
};

/** Edit form — নিজের proxy, তাই password সহ */
export const getSavedProxy = async (userId: string, id: string) => {
  const p = await findOwned(userId, id);
  return { ...p, password: decryptSecret(p.password) };
};

export const createSavedProxy = async (userId: string, input: SavedProxyInput) => {
  await assertRoom(userId, 1);
  const { password, ...rest } = await prisma.savedProxy.create({ data: { userId, ...inputData(input) } });
  return { ...rest, hasPassword: !!password };
};

export const importSavedProxies = async (userId: string, text: string, type: SavedProxyType, dryRun: boolean) => {
  const { proxies, errors } = parseProxyList(text, type);
  if (dryRun) return { imported: 0, valid: proxies.length, errors };
  if (!proxies.length) throw new AppError("No valid proxies found.", 400, "NOTHING_TO_IMPORT", { errors });
  await assertRoom(userId, proxies.length);
  const { count } = await prisma.savedProxy.createMany({
    data: proxies.map((p) => ({
      userId,
      name: p.name,
      type: p.type,
      host: p.host,
      port: p.port,
      username: p.username,
      password: encryptSecret(p.password),
    })),
  });
  return { imported: count, valid: proxies.length, errors };
};

/** Saved proxy বদলালে যেসব profile এটা ব্যবহার করে তাদের copy-ও বদলায় */
export const updateSavedProxy = async (userId: string, id: string, input: SavedProxyInput) => {
  const before = await findOwned(userId, id);
  const data = inputData(input);
  const connectionChanged =
    before.type !== data.type ||
    before.host !== data.host ||
    before.port !== data.port ||
    before.username !== data.username ||
    decryptSecret(before.password) !== (input.password || null);

  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.savedProxy.update({
      where: { id },
      // connection বদলালে পুরনো check-এর ফল আর ঠিক নয়
      data: connectionChanged ? { ...data, ...CLEAR_CHECK } : data,
    });
    await tx.proxy.updateMany({ where: { savedProxyId: id }, data: connectionFields(p) });
    return p;
  });
  const { password, ...rest } = updated;
  return { ...rest, hasPassword: !!password };
};

/** মুছলে profile-গুলো নিজের copy রেখে দেয় (custom proxy হয়ে যায়) */
export const deleteSavedProxies = async (userId: string, list: string[]) => {
  const unique = uniqueIds(list);
  const owned = await prisma.savedProxy.findMany({ where: { id: { in: unique }, userId }, select: { id: true } });
  const ownedIds = owned.map((o) => o.id);
  await prisma.$transaction([
    prisma.proxy.updateMany({ where: { savedProxyId: { in: ownedIds } }, data: { setting: "custom" } }),
    prisma.savedProxy.deleteMany({ where: { id: { in: ownedIds } } }),
  ]);
  return { deleted: ownedIds.length };
};

// ─── Check ───────────────────────────────────────────────────

const runCheck = async (p: Connection & { id: string }) => {
  const result = await checkProxyService({
    type: p.type as SavedProxyType,
    host: p.host,
    port: p.port,
    username: p.username,
    password: decryptSecret(p.password),
  });
  const { password, ...rest } = await prisma.savedProxy.update({
    where: { id: p.id },
    data: {
      checkedAt: new Date(),
      checkStatus: result.success ? "ok" : "failed",
      checkIp: result.ip ?? null,
      checkCountry: result.country ?? null,
      checkCity: result.city ?? null,
      checkIsp: result.isp ?? null,
      checkKind: result.kind ?? null,
      checkTimezone: result.timezone ?? null,
      checkLatencyMs: result.latencyMs ?? null,
      checkSpamLists: result.success && result.spamListsChecked ? (result.spamLists ?? []).join(",") : null,
      checkKnownProxy: result.success ? (result.knownProxy ?? null) : null,
      checkError: result.success ? null : (result.error ?? "Check failed").slice(0, 300),
    },
  });
  return { ...rest, hasPassword: !!password };
};

/** একসাথে সর্বোচ্চ ৫০টা — ৫টা করে parallel */
export const checkSavedProxies = async (userId: string, list: string[]) => {
  const unique = uniqueIds(list, 50);
  const rows = await prisma.savedProxy.findMany({ where: { id: { in: unique }, userId } });
  const results = [];
  for (let i = 0; i < rows.length; i += 5) {
    results.push(...(await Promise.all(rows.slice(i, i + 5).map(runCheck))));
  }
  return results;
};

// ─── Profile-এ assign ────────────────────────────────────────

export const assignSavedProxy = async (userId: string, id: string, profileIds: string[]) => {
  const proxy = await findOwned(userId, id);
  const unique = uniqueIds(profileIds);
  const profiles = await prisma.profile.findMany({
    where: { id: { in: unique }, userId, deletedAt: null },
    select: { id: true },
  });
  const data = { ...connectionFields(proxy), setting: "saved", savedProxyId: proxy.id };
  await prisma.$transaction(
    profiles.map((p) =>
      prisma.proxy.upsert({
        where: { profileId: p.id },
        create: { ...data, profileId: p.id },
        update: data,
      }),
    ),
  );
  return { assigned: profiles.length };
};

/** Profile form থেকে saved proxy বাছলে — সেই proxy-র copy (নিজের না হলে 404) */
export const savedProxyForProfile = async (userId: string, id: string) => {
  const proxy = await findOwned(userId, id);
  return { ...connectionFields(proxy), setting: "saved", savedProxyId: proxy.id, ipChecker: "ip-api" };
};

// ─── Backup proxies (failover) ───────────────────────────────

/** Only saved proxies of this workspace, in the given order, at most 5 */
export const ownedBackupIds = async (userId: string, ids: unknown): Promise<string[] | undefined> => {
  if (ids === undefined) return undefined;
  if (!Array.isArray(ids)) return [];
  const unique = [...new Set(ids.filter((v): v is string => typeof v === "string"))].slice(0, 5);
  if (!unique.length) return [];
  const rows = await prisma.savedProxy.findMany({ where: { id: { in: unique }, userId }, select: { id: true } });
  const owned = new Set(rows.map((r) => r.id));
  return unique.filter((id) => owned.has(id));
};

/** Connection details (password decrypted) for the desktop launcher */
export const backupConnections = async (userId: string, ids: string[]) => {
  if (!ids.length) return [];
  const rows = await prisma.savedProxy.findMany({ where: { id: { in: ids }, userId } });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids
    .map((id) => byId.get(id))
    .filter((r): r is NonNullable<typeof r> => !!r)
    .map((r) => ({ id: r.id, name: r.name, type: r.type, host: r.host, port: r.port, username: r.username, password: decryptSecret(r.password) }));
};
