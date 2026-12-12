import crypto from "crypto";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { effectivePlan } from "../billing/billing.service.js";
import { isBlocked } from "../../shared/utils/suspension.js";

// Cloud REST API keys. The full key is shown once; only its sha256 is kept.
// A key acts as the workspace owner, limited to its scopes.

export const SCOPES = [
  "profiles:read",
  "profiles:write",
  "proxies:read",
  "proxies:write",
  "groups:read",
  "groups:write",
  "launch",
  "webhooks",
] as const;
export type Scope = (typeof SCOPES)[number];

const KEY_PREFIX = "dl_live_";
const MAX_KEYS = 20;

export const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");

export const looksLikeApiKey = (token: string) => token.startsWith(KEY_PREFIX) && token.length > KEY_PREFIX.length + 20;

const view = (k: {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdBy: string;
  lastUsedAt: Date | null;
  lastUsedIp: string | null;
  expiresAt: Date | null;
  createdAt: Date;
}) => ({
  id: k.id,
  name: k.name,
  prefix: k.prefix,
  scopes: k.scopes,
  createdBy: k.createdBy,
  lastUsedAt: k.lastUsedAt,
  lastUsedIp: k.lastUsedIp,
  expiresAt: k.expiresAt,
  createdAt: k.createdAt,
});

export const listKeys = async (ownerId: string) =>
  (await prisma.apiKey.findMany({ where: { ownerId, revokedAt: null }, orderBy: { createdAt: "desc" } })).map(view);

export const createKey = async (ownerId: string, createdBy: string, input: { name: string; scopes: Scope[]; expiresInDays?: number | null }) => {
  const { plan } = await effectivePlan(ownerId);
  if (!plan.apiRpm) {
    throw new AppError(`The ${plan.name} plan doesn't include the API. Upgrade your plan to use API keys.`, 403, "PLAN_NO_API");
  }
  if ((await prisma.apiKey.count({ where: { ownerId, revokedAt: null } })) >= MAX_KEYS) {
    throw new AppError(`You can have up to ${MAX_KEYS} API keys. Delete one you no longer use.`, 400, "TOO_MANY_KEYS");
  }
  const key = KEY_PREFIX + crypto.randomBytes(24).toString("base64url");
  const row = await prisma.apiKey.create({
    data: {
      ownerId,
      name: input.name,
      prefix: key.slice(0, KEY_PREFIX.length + 4),
      hash: sha256(key),
      scopes: [...new Set(input.scopes)],
      createdBy,
      expiresAt: input.expiresInDays ? new Date(Date.now() + input.expiresInDays * 86400_000) : null,
    },
  });
  return { key, apiKey: view(row) };
};

export const revokeKey = async (ownerId: string, id: string) => {
  const { count } = await prisma.apiKey.updateMany({ where: { id, ownerId, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!count) throw new AppError("API key not found", 404, "API_KEY_NOT_FOUND");
  return (await prisma.apiKey.findUnique({ where: { id } }))!;
};

// last-used writes at most once a minute per key
const lastTouch = new Map<string, number>();

/** The key behind a "Bearer dl_live_…" header, with its owner — or an error */
export const authenticateKey = async (token: string, ip: string | null) => {
  const row = await prisma.apiKey.findUnique({ where: { hash: sha256(token) } });
  if (!row || row.revokedAt) throw new AppError("This API key isn't valid.", 401, "INVALID_API_KEY");
  if (row.expiresAt && row.expiresAt < new Date()) throw new AppError("This API key has expired.", 401, "API_KEY_EXPIRED");
  const owner = await prisma.user.findUnique({ where: { id: row.ownerId }, select: { id: true, email: true, suspendedAt: true, suspendedUntil: true } });
  if (!owner || (await isBlocked(owner))) throw new AppError("This account can't use the API.", 403, "ACCOUNT_SUSPENDED");
  const { plan } = await effectivePlan(owner.id);
  if (!plan.apiRpm) throw new AppError(`The ${plan.name} plan doesn't include the API.`, 403, "PLAN_NO_API");
  const now = Date.now();
  if (now - (lastTouch.get(row.id) ?? 0) > 60_000) {
    lastTouch.set(row.id, now);
    void prisma.apiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date(), lastUsedIp: ip?.slice(0, 64) ?? null } }).catch(() => undefined);
  }
  return { key: row, owner, rpm: plan.apiRpm };
};

// requests per key in the current minute (one server)
const windows = new Map<string, { minute: number; count: number }>();

/** true if this request is within the key's per-minute limit */
export const takeRequest = (keyId: string, rpm: number) => {
  const minute = Math.floor(Date.now() / 60_000);
  const w = windows.get(keyId);
  if (!w || w.minute !== minute) {
    windows.set(keyId, { minute, count: 1 });
    return { ok: true, remaining: rpm - 1, resetSec: 60 - (Math.floor(Date.now() / 1000) % 60) };
  }
  w.count++;
  return { ok: w.count <= rpm, remaining: Math.max(0, rpm - w.count), resetSec: 60 - (Math.floor(Date.now() / 1000) % 60) };
};
