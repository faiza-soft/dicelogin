import type { Locale } from "@/i18n/config";
import { day } from "@/i18n/format";

/** "31 December 2026" — the last free day (the offer ends at the start of the next one, UTC) */
export const lastFreeDay = (until: string, lang: Locale = "en") => day(new Date(new Date(until).getTime() - 1), lang);

/** "1 January 2027" — the first day the plans are paid */
export const firstPaidDay = (until: string, lang: Locale = "en") => day(new Date(until), lang);
