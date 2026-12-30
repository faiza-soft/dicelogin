import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import AppError from "../../shared/errors/AppError.js";

// Extra protection (P9, experimental, off by default) — values changed with page scripts on DiceCore,
// Firefox's own fingerprinting protection on DiceFox. Each profile has its own seed, so its values
// stay the same between visits and differ from other profiles.

export const protectionSchema = z
  .object({
    enabled: z.boolean().default(false),
    /** set by the server; a duplicate gets a new one */
    seed: z
      .string()
      .regex(/^[0-9a-f]{16,64}$/)
      .optional(),
    /** how values are changed (desktop: electron/protection.ts); set by the server together with the seed */
    noise: z.union([z.literal(1), z.literal(2)]).optional(),
    canvas: z.boolean().default(true),
    /** off by default: the change that sites notice first */
    webglImage: z.boolean().default(false),
    audio: z.boolean().default(true),
    clientRects: z.boolean().default(true),
    /** real: this computer's graphics card · masked: a common one for the profile's OS */
    webgl: z.enum(["real", "masked"]).default("real"),
    /** auto: hidden when WebGL is masked (so the two can't disagree) */
    webgpu: z.enum(["auto", "real", "hide"]).default("auto"),
    deviceMemory: z.union([z.literal(0.5), z.literal(1), z.literal(2), z.literal(4), z.literal(8)]).nullable().default(null),
    /** desktop: a plugged-in computer (full, charging) */
    battery: z.enum(["real", "desktop"]).default("real"),
    mediaDevices: z
      .object({
        audioinput: z.number().int().min(0).max(4),
        audiooutput: z.number().int().min(0).max(4),
        videoinput: z.number().int().min(0).max(4),
      })
      .nullable()
      .default(null),
    /** masked: a normal broadband connection instead of this computer's */
    network: z.enum(["real", "masked"]).default("real"),
    /** os: only voices that the profile's operating system would have */
    voices: z.enum(["real", "os"]).default("os"),
  })
  .strict();

export type Protection = z.infer<typeof protectionSchema>;

const newSeed = () => crypto.randomBytes(16).toString("hex");

/**
 * Prisma data for create / update: absent → unchanged; null → off.
 * A missing seed is kept from before (update) or made new.
 */
export const protectionData = (raw: unknown, previous?: unknown) => {
  if (raw === undefined) return {};
  if (raw === null) return { protection: Prisma.DbNull };
  const r = protectionSchema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new AppError(`Extra protection: ${issue.path.join(".") || "value"} — ${issue.message}`, 400, "INVALID_PROTECTION");
  }
  const old = previous as { seed?: unknown; noise?: unknown } | null | undefined;
  const kept = typeof old?.seed === "string" && /^[0-9a-f]{16,64}$/.test(old.seed) ? old.seed : undefined;
  const seed = r.data.seed ?? kept ?? newSeed();
  // a seed from before stays with its way of changing values, or the profile would look different to its sites
  const noise = r.data.seed && r.data.seed !== kept ? (r.data.noise ?? 1) : kept ? (old?.noise === 2 ? 2 : 1) : 2;
  return { protection: { ...r.data, seed, noise } as Prisma.InputJsonObject };
};

/**
 * Bulk edit: turn it on or off and keep the profile's own choices and seed, so on → off → on brings the same values
 * back. Never set before: the recommended choices. null = nothing to change.
 */
export const protectionSwitched = (current: unknown, on: boolean) => {
  const had = current && typeof current === "object" ? (current as Record<string, unknown>) : null;
  if ((had?.enabled === true) === on) return null;
  return protectionData({ ...(protectionForCopy(had) ?? {}), enabled: on }, had);
};

/** For duplicates, templates and files: the same settings, but never the same seed */
export const protectionForCopy = (p: unknown) => {
  if (!p || typeof p !== "object") return undefined;
  const { seed: _seed, noise: _noise, ...rest } = p as Record<string, unknown>;
  void _seed;
  void _noise;
  return rest;
};
