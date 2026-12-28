import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PricingPage from "@/features/site/pages/PricingPage";
import { isLocale, pageMetadata, type LangParams } from "@/i18n/config";
import { PRICING_PAGE } from "@/i18n/pages/pricing";

export const revalidate = 300;

export async function generateMetadata({ params }: LangParams): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? pageMetadata(lang, "/pricing", PRICING_PAGE[lang].title, PRICING_PAGE[lang].description) : {};
}

export default async function LocalizedPricing({ params }: LangParams) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <PricingPage lang={lang} />;
}
