// Website languages. English lives at the usual addresses (/pricing); the others under their code (/ru/pricing).
// Inside the app those pages are /l/<code>/… — next.config rewrites /ru/… there, so visitors never see /l/.

export const LOCALES = ["en", "ru", "zh", "vi", "pt", "es"] as const;
export type Locale = (typeof LOCALES)[number];
/** The languages with their own addresses (English has none) */
export const OTHER_LOCALES = LOCALES.filter((l) => l !== "en") as Exclude<Locale, "en">[];

export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  ru: "Русский",
  zh: "简体中文",
  vi: "Tiếng Việt",
  pt: "Português",
  es: "Español",
};

/** For Intl (numbers, dates, plurals) and hreflang */
export const LOCALE_TAGS: Record<Locale, string> = { en: "en", ru: "ru", zh: "zh-CN", vi: "vi", pt: "pt-BR", es: "es" };

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

/** Pages that exist in every language; links to any other page stay in English */
export const LOCALIZED_PATHS = ["/", "/pricing", "/download", "/features", "/use-cases", "/about", "/contact", "/antidetect-browser", "/compare", "/docs", "/blog"] as const;

/** Sections whose every page (/features/proxies …) is translated too */
const LOCALIZED_SECTIONS = ["/features/", "/use-cases/", "/antidetect-browser/", "/compare/", "/docs/", "/blog/"];

const pathOf = (href: string) => href.split(/[?#]/)[0] || "/";

/** Is this page (a path without the language) translated? */
export const isLocalized = (path: string) =>
  (LOCALIZED_PATHS as readonly string[]).includes(path) || LOCALIZED_SECTIONS.some((s) => path.startsWith(s) && path.length > s.length);

/** A link for a page in this language: /pricing → /ru/pricing (only for pages that are translated) */
export const localHref = (lang: Locale, href: string) => {
  if (lang === "en" || !href.startsWith("/") || !isLocalized(pathOf(href))) return href;
  return href === "/" ? `/${lang}` : href.startsWith("/?") || href.startsWith("/#") ? `/${lang}${href.slice(1)}` : `/${lang}${href}`;
};

/** "/ru/pricing" or "/l/ru/pricing" (the page inside the app) → { lang: "ru", path: "/pricing" } */
export const splitLocale = (pathname: string): { lang: Locale; path: string } => {
  const m = pathname.match(/^\/(?:l\/)?([a-z]{2})(?=\/|$)/);
  if (m && isLocale(m[1]) && m[1] !== "en") return { lang: m[1], path: pathname.slice(m[0].length) || "/" };
  return { lang: "en", path: pathname || "/" };
};

/** The same page in another language, or that language's home page when the page isn't translated */
export const switchHref = (path: string, to: Locale) => (isLocalized(path) ? localHref(to, path) : localHref(to, "/"));

/** hreflang links for a translated page (Next metadata `alternates`) */
export const alternatesFor = (path: string, lang: Locale) => ({
  canonical: localHref(lang, path),
  languages: {
    ...Object.fromEntries(LOCALES.map((l) => [LOCALE_TAGS[l], localHref(l, path)])),
    "x-default": path,
  },
});

/** A translated page's title, description and language links */
export const pageMetadata = (lang: Locale, path: string, title: string, description: string) => ({
  title,
  description,
  alternates: alternatesFor(path, lang),
  openGraph: { title, description, url: localHref(lang, path) },
});

/** The props of a page under /l/[lang] */
export type LangParams = { params: Promise<{ lang: string }> };
