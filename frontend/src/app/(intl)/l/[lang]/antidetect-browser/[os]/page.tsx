import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SystemPage, systemMeta } from "@/features/site/pages/GuidePages";
import { SYSTEMS_SEO } from "@/content/compare";
import { isLocale, pageMetadata } from "@/i18n/config";

type Props = { params: Promise<{ lang: string; os: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => SYSTEMS_SEO.map((s) => ({ os: s.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, os } = await params;
  const s = isLocale(lang) ? systemMeta(lang, os) : undefined;
  return s && isLocale(lang) ? pageMetadata(lang, `/antidetect-browser/${os}`, s.title, s.intro) : {};
}

export default async function LocalizedSystem({ params }: Props) {
  const { lang, os } = await params;
  if (!isLocale(lang)) notFound();
  return <SystemPage lang={lang} slug={os} />;
}
