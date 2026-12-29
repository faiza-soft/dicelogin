import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocArticle } from "@/features/site/pages/ContentPages";
import { OTHER_LOCALES, isLocale, pageMetadata } from "@/i18n/config";
import { getLocalEntry, listLocalEntries } from "@/lib/content";

type Props = { params: Promise<{ lang: string; slug: string }> };

export const revalidate = 60;
export const generateStaticParams = async () =>
  (await Promise.all(OTHER_LOCALES.map(async (lang) => (await listLocalEntries("docs", lang)).map((d) => ({ lang, slug: d.slug }))))).flat();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const doc = await getLocalEntry("docs", lang, slug);
  return doc ? pageMetadata(lang, `/docs/${slug}`, doc.title, doc.description) : {};
}

export default async function LocalizedDocPage({ params }: Props) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  return <DocArticle lang={lang} slug={slug} />;
}
