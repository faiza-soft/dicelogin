import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DownloadPage from "@/features/site/pages/DownloadPage";
import { isLocale, pageMetadata, type LangParams } from "@/i18n/config";
import { DOWNLOAD_PAGE } from "@/i18n/pages/download";

export const revalidate = 300;

export async function generateMetadata({ params }: LangParams): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? pageMetadata(lang, "/download", DOWNLOAD_PAGE[lang].title, DOWNLOAD_PAGE[lang].description) : {};
}

export default async function LocalizedDownload({ params }: LangParams) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <DownloadPage lang={lang} />;
}
