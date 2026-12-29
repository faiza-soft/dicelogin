import { describe, expect, it } from "vitest";
import { LOCALES, alternatesFor, localHref, splitLocale, switchHref } from "./config";
import { fmt, plural } from "./format";
import { en } from "./messages/en";
import { messages } from "./messages";
import { COMPANY_PAGES } from "./pages/company";
import { COMPARE_PAGE } from "./pages/compare";
import { DOWNLOAD_PAGE } from "./pages/download";
import { FEATURES_PAGE } from "./pages/features";
import { GUIDE_PAGE } from "./pages/guide";
import { PRICING_PAGE } from "./pages/pricing";
import { USE_CASES_PAGE } from "./pages/useCases";

const PAGES = { COMPANY_PAGES, COMPARE_PAGE, DOWNLOAD_PAGE, FEATURES_PAGE, GUIDE_PAGE, PRICING_PAGE, USE_CASES_PAGE };

describe("website languages", () => {
  it("links stay in the language only for translated pages", () => {
    expect(localHref("ru", "/")).toBe("/ru");
    expect(localHref("ru", "/#pricing")).toBe("/ru#pricing");
    expect(localHref("en", "/")).toBe("/");
    expect(localHref("zh", "/docs")).toBe("/zh/docs");
    expect(localHref("zh", "/changelog")).toBe("/changelog");
    expect(localHref("vi", "/features/proxies")).toBe("/vi/features/proxies");
    expect(localHref("vi", "/features/")).toBe("/features/");
    expect(localHref("zh", "https://example.com/")).toBe("https://example.com/");
  });

  it("reads the language from the address, in the browser and inside the app", () => {
    expect(splitLocale("/ru")).toEqual({ lang: "ru", path: "/" });
    expect(splitLocale("/l/vi")).toEqual({ lang: "vi", path: "/" });
    expect(splitLocale("/pricing")).toEqual({ lang: "en", path: "/pricing" });
    // a page whose name only starts like a language stays English
    expect(splitLocale("/es-guide")).toEqual({ lang: "en", path: "/es-guide" });
    expect(switchHref("/", "pt")).toBe("/pt");
    expect(switchHref("/docs/api", "pt")).toBe("/pt/docs/api");
    expect(switchHref("/changelog", "pt")).toBe("/pt");
    expect(switchHref("/", "en")).toBe("/");
  });

  it("names every language version for search engines", () => {
    const a = alternatesFor("/", "es");
    expect(a.canonical).toBe("/es");
    expect(a.languages).toMatchObject({ en: "/", ru: "/ru", "zh-CN": "/zh", "pt-BR": "/pt", "x-default": "/" });
  });

  it("fills in values and picks the plural form", () => {
    expect(fmt("Up to {n} profiles", { n: 5 })).toBe("Up to 5 profiles");
    const ru = messages("ru").pricingTable.profiles;
    expect(plural(ru, 1, "ru")).toBe("1 профиль");
    expect(plural(ru, 3, "ru")).toBe("3 профиля");
    expect(plural(ru, 3000, "ru")).toBe("3\u00a0000 профилей");
    expect(plural(en.pricingTable.profiles, 1, "en")).toBe("1 profile");
    expect(plural(messages("zh").pricingTable.profiles, 150, "zh")).toBe("150 个配置文件");
  });

  it("every language keeps the placeholders of the English text", () => {
    // {a} ("a" or "an") is only for English
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).filter((h) => h !== "{a}").sort().join(",");
    const walk = (a: unknown, b: unknown, path: string, lang: string) => {
      if (typeof a === "string") {
        expect(typeof b, `${lang}: ${path} is missing`).toBe("string");
        // a plural form may leave out {n} only where the language writes the number in words (not here)
        expect(holes(b as string), `${lang}: ${path}`).toBe(holes(a));
      } else if (a && typeof a === "object") {
        for (const k of Object.keys(a)) if (k !== "one" || (b as Record<string, unknown>)[k] !== undefined) walk((a as never)[k], (b as never)[k], `${path}.${k}`, lang);
      }
    };
    for (const lang of LOCALES) walk(en, messages(lang), "", lang);
    for (const [name, page] of Object.entries(PAGES)) for (const lang of LOCALES) walk(page.en, page[lang], name, lang);
  });
});
