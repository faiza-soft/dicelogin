import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogIndex } from "@/features/site/pages/ContentPages";
import { isLocale, pageMetadata, type LangParams } from "@/i18n/config";
import { CONTENT_PAGE } from "@/i18n/pages/content";

export const revalidate = 60;

export async function generateMetadata({ params }: LangParams): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = CONTENT_PAGE[lang];
  return pageMetadata(lang, "/blog", t.blogTitle, t.blogDescription);
}

export default async function LocalizedBlogPage({ params }: LangParams) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <BlogIndex lang={lang} />;
}
