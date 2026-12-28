import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompareHub } from "@/features/site/pages/ComparePages";
import { isLocale, pageMetadata, type LangParams } from "@/i18n/config";
import { COMPARE_PAGE } from "@/i18n/pages/compare";

export const revalidate = 300;

export async function generateMetadata({ params }: LangParams): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? pageMetadata(lang, "/compare", COMPARE_PAGE[lang].hubTitle, COMPARE_PAGE[lang].hubDescription) : {};
}

export default async function LocalizedCompare({ params }: LangParams) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <CompareHub lang={lang} />;
}
