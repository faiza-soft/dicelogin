import type { HeaderWords } from "@/components/site/SiteHeader";
import type { Locale } from "./config";
import { messages } from "./messages";

/** What the (browser-side) header needs in a language */
export const headerWords = (lang: Locale): HeaderWords => {
  const t = messages(lang);
  return { header: t.header, features: t.features, useCases: t.useCases };
};
