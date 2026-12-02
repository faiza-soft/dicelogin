import { Prisma } from "@prisma/client";
import { z } from "zod";
import AppError from "../../shared/errors/AppError.js";

// Browser customization (P8) — genuine browser settings the desktop app writes into the profile
// folder before it opens: bookmarks, what opens at start, home page, colour, downloads and a few
// privacy toggles. Nothing here is injected into pages.

const webUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((u) => {
    try {
      return ["http:", "https:"].includes(new URL(u).protocol);
    } catch {
      return false;
    }
  }, "Use a full web address (https://…)");

export const browserPrefsSchema = z
  .object({
    bookmarks: z
      .array(
        z.object({
          name: z.string().trim().max(200).default(""),
          url: webUrl,
          /** "" = straight on the bookmarks bar; otherwise a folder of that name on the bar */
          folder: z.string().trim().max(100).default(""),
        }),
      )
      .max(500)
      .default([]),
    /** pages: the start page and the profile's start pages · continue: reopen the last session's tabs */
    startup: z.enum(["pages", "continue"]).default("pages"),
    homepage: webUrl.nullable().default(null),
    /** #rrggbb — browser colour (DiceCore) and the start-page badge */
    themeColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #e5000f")
      .nullable()
      .default(null),
    /** a folder on the computer (e.g. D:\Downloads\Shop 1); null = the browser's usual one */
    downloadDir: z
      .string()
      .trim()
      .max(260)
      // Windows (D:\Downloads) or macOS / Linux (/Users/me/Downloads); no characters a folder name can't have
      .refine(
        (p) => (/^[a-zA-Z]:[\\/]/.test(p) && !/[<>"|?*]/.test(p.slice(2))) || (/^\/[^\0]*$/.test(p) && !p.includes("/../")),
        "Use a full folder path, like D:\\Downloads or /Users/me/Downloads",
      )
      .nullable()
      .default(null),
    askWhereToSave: z.boolean().default(false),
    thirdPartyCookies: z.enum(["default", "block"]).default("default"),
    savePasswords: z.boolean().default(true),
    translate: z.boolean().default(true),
    notifications: z.enum(["ask", "allow", "block"]).default("ask"),
    popups: z.enum(["block", "allow"]).default("block"),
  })
  .strict();

export type BrowserPrefs = z.infer<typeof browserPrefsSchema>;

/** Prisma data for create / update: absent → unchanged; null → back to the defaults */
export const browserPrefsData = (raw: unknown) => {
  if (raw === undefined) return {};
  if (raw === null) return { browserPrefs: Prisma.DbNull };
  const r = browserPrefsSchema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new AppError(`Browser settings: ${issue.path.join(".") || "value"} — ${issue.message}`, 400, "INVALID_BROWSER_PREFS");
  }
  return { browserPrefs: r.data as Prisma.InputJsonObject };
};
