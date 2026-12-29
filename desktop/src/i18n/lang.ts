/**
 * The app's language. English is written in the code; the other languages are dictionaries
 * (dict/<code>.ts) keyed by that English text. Chosen in Settings → Language; at first the
 * computer's language when we have it, otherwise English. Changing it reloads the window.
 */
export const LANGS = ["en", "ru", "zh", "vi", "pt", "es"] as const;
export type Lang = (typeof LANGS)[number];

/** each language in its own words, for the picker */
export const LANG_NAMES: Record<Lang, string> = {
  en: "English",
  ru: "Русский",
  zh: "简体中文",
  vi: "Tiếng Việt",
  pt: "Português",
  es: "Español",
};

/** for Intl (dates, numbers) */
export const LANG_TAGS: Record<Lang, string> = { en: "en", ru: "ru", zh: "zh-CN", vi: "vi", pt: "pt-BR", es: "es" };

const KEY = "dicelogin.lang";

const isLang = (v: unknown): v is Lang => typeof v === "string" && (LANGS as readonly string[]).includes(v);

/** the computer's language, if it's one of ours */
export const systemLang = (): Lang => {
  try {
    const code = (navigator.language || "en").toLowerCase().split("-")[0];
    return isLang(code) ? code : "en";
  } catch {
    return "en";
  }
};

let current: Lang | null = null;

export const getLang = (): Lang => {
  if (current) return current;
  try {
    const saved = localStorage.getItem(KEY);
    current = isLang(saved) ? saved : systemLang();
  } catch {
    return "en";
  }
  return current;
};

/** saves the language and reloads the window, so everything shows in it */
export const setLang = (lang: Lang) => {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* storage unavailable */
  }
  window.location.reload();
};
