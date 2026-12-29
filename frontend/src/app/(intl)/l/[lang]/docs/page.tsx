import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocsHome } from "@/features/site/pages/ContentPages";
import { isLocale, pageMetadata, type LangParams } from "@/i18n/config";
import { CONTENT_PAGE } from "@/i18n/pages/content";

export const revalidate = 60;

export async function generateMetadata({ params }: LangParams): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = CONTENT_PAGE[lang];
  return pageMetadata(lang, "/docs", t.docsTitle, t.docsDescription);
}

export default async function LocalizedDocsPage({ params }: LangParams) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <DocsHome lang={lang} />;
}
