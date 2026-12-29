import { getLang, type Lang } from "./lang";
import ru from "./dict/ru";
import zh from "./dict/zh";
import vi from "./dict/vi";
import pt from "./dict/pt";
import es from "./dict/es";
import type { Dict, Entry } from "./types";

// Text in the app's language. English is the key: tr(<English text>, { name }).
// A language that lacks a text shows the English. Changing the language reloads the window
// (Settings → Language), so text worked out once — in lists, at import — is right too.

const DICTS: Record<Exclude<Lang, "en">, Dict> = { ru, zh, vi, pt, es };

type Vars = Record<string, string | number | null | undefined>;

const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k] ?? "") : all)) : text);

const pick = (entry: Entry | undefined, lang: Lang, n: number | null): string | undefined => {
  if (entry === undefined) return undefined;
  if (typeof entry === "string") return entry;
  const rule = new Intl.PluralRules(lang === "pt" ? "pt-BR" : lang).select(n ?? 0);
  return entry[rule] ?? entry.other;
};

/** the number a plural follows: {n}, else the first number among the values */
const countOf = (vars?: Vars) => {
  if (!vars) return null;
  if (typeof vars.n === "number") return vars.n;
  const first = Object.values(vars).find((v) => typeof v === "number");
  return typeof first === "number" ? first : null;
};

export function translate(lang: Lang, text: string, vars?: Vars): string {
  if (lang === "en") return fill(text, vars);
  return fill(pick(DICTS[lang][text], lang, countOf(vars)) ?? text, vars);
}

/** a count: the plural English is the key; a language gives its own forms ({ one, few, many, other }) */
export function translateCount(lang: Lang, n: number, one: string, many: string, vars?: Vars): string {
  const all = { n, ...vars };
  if (lang === "en") return fill(n === 1 ? one : many, all);
  return fill(pick(DICTS[lang][many], lang, n) ?? (n === 1 ? one : many), all);
}

/** text in the app's language */
export const tr = (text: string, vars?: Vars) => translate(getLang(), text, vars);
/** a count in the app's language: trn(n, <one>, <other>) */
export const trn = (n: number, one: string, many: string, vars?: Vars) => translateCount(getLang(), n, one, many, vars);
