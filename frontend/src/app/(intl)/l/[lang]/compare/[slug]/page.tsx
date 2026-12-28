import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComparePage, compareMeta } from "@/features/site/pages/ComparePages";
import { COMPETITORS } from "@/content/compare";
import { isLocale, pageMetadata } from "@/i18n/config";

type Props = { params: Promise<{ lang: string; slug: string }> };

export const revalidate = 300;
export const dynamicParams = false;
export const generateStaticParams = () => COMPETITORS.map((c) => ({ slug: c.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const m = isLocale(lang) ? compareMeta(lang, slug) : undefined;
  return m && isLocale(lang) ? pageMetadata(lang, `/compare/${slug}`, m.title, m.description) : {};
}

export default async function LocalizedComparePage({ params }: Props) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  return <ComparePage lang={lang} slug={slug} />;
}
