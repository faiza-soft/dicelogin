import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeaturesPage } from "@/features/site/pages/FeaturesPage";
import { isLocale, pageMetadata, type LangParams } from "@/i18n/config";
import { FEATURES_PAGE } from "@/i18n/pages/features";

export async function generateMetadata({ params }: LangParams): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? pageMetadata(lang, "/features", FEATURES_PAGE[lang].title, FEATURES_PAGE[lang].description) : {};
}

export default async function LocalizedFeatures({ params }: LangParams) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <FeaturesPage lang={lang} />;
}
