import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UseCasePage, caseMeta } from "@/features/site/pages/UseCasesPage";
import { USE_CASES } from "@/content/site";
import { isLocale, pageMetadata } from "@/i18n/config";

type Props = { params: Promise<{ lang: string; slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => USE_CASES.map((u) => ({ slug: u.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const u = isLocale(lang) ? caseMeta(lang, slug) : undefined;
  return u && isLocale(lang) ? pageMetadata(lang, `/use-cases/${slug}`, u.title, u.summary) : {};
}

export default async function LocalizedUseCase({ params }: Props) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  return <UseCasePage lang={lang} slug={slug} />;
}
