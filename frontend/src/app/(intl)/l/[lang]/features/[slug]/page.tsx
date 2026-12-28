import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeaturePage, featureMeta } from "@/features/site/pages/FeaturesPage";
import { FEATURES } from "@/content/site";
import { isLocale, pageMetadata } from "@/i18n/config";

type Props = { params: Promise<{ lang: string; slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => FEATURES.map((f) => ({ slug: f.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const f = isLocale(lang) ? featureMeta(lang, slug) : undefined;
  return f && isLocale(lang) ? pageMetadata(lang, `/features/${slug}`, f.title, f.summary) : {};
}

export default async function LocalizedFeature({ params }: Props) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  return <FeaturePage lang={lang} slug={slug} />;
}
