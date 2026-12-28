import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AboutPage } from "@/features/site/pages/CompanyPages";
import { isLocale, pageMetadata, type LangParams } from "@/i18n/config";
import { COMPANY_PAGES } from "@/i18n/pages/company";

export async function generateMetadata({ params }: LangParams): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = COMPANY_PAGES[lang].about;
  return pageMetadata(lang, "/about", t.title, t.description);
}

export default async function LocalizedPage({ params }: LangParams) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <AboutPage lang={lang} />;
}
