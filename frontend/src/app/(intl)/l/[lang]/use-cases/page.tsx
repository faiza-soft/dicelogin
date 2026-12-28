import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UseCasesPage } from "@/features/site/pages/UseCasesPage";
import { isLocale, pageMetadata, type LangParams } from "@/i18n/config";
import { USE_CASES_PAGE } from "@/i18n/pages/useCases";

export async function generateMetadata({ params }: LangParams): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? pageMetadata(lang, "/use-cases", USE_CASES_PAGE[lang].title, USE_CASES_PAGE[lang].description) : {};
}

export default async function LocalizedUseCases({ params }: LangParams) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <UseCasesPage lang={lang} />;
}
