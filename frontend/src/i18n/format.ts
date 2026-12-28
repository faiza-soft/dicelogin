import { LOCALE_TAGS, type Locale } from "./config";

/** "{n} profiles" + { n: 5 } → "5 profiles" */
export const fmt = (text: string, vars: Record<string, string | number> = {}) =>
  text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));

/** Plural forms by Intl.PluralRules category; `other` is always there */
export type Plural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

export const count = (n: number, lang: Locale) => n.toLocaleString(LOCALE_TAGS[lang]);

/** "{n} profiles" in the right plural form, the number written the language's way */
export const plural = (forms: Plural, n: number, lang: Locale, vars: Record<string, string | number> = {}) =>
  fmt(forms[new Intl.PluralRules(LOCALE_TAGS[lang]).select(n)] ?? forms.other, { n: count(n, lang), ...vars });

/** A day written the language's way: 31 December 2026, 31 декабря 2026 г., 2026年12月31日 */
export const day = (date: Date, lang: Locale) =>
  date.toLocaleDateString(lang === "en" ? "en-GB" : LOCALE_TAGS[lang], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
