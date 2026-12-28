import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuidePage } from "@/features/site/pages/GuidePages";
import { isLocale, pageMetadata, type LangParams } from "@/i18n/config";
import { GUIDE_PAGE } from "@/i18n/pages/guide";

export async function generateMetadata({ params }: LangParams): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? pageMetadata(lang, "/antidetect-browser", GUIDE_PAGE[lang].title, GUIDE_PAGE[lang].description) : {};
}

export default async function LocalizedGuide({ params }: LangParams) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <GuidePage lang={lang} />;
}
