import type { Locale } from "../config";
import { en, type Messages } from "./en";
import { es } from "./es";
import { pt } from "./pt";
import { ru } from "./ru";
import { vi } from "./vi";
import { zh } from "./zh";

export type { Messages };

const ALL: Record<Locale, Messages> = { en, ru, zh, vi, pt, es };

/** The website's words in a language */
export const messages = (lang: Locale): Messages => ALL[lang];
