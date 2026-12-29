import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogArticle } from "@/features/site/pages/ContentPages";
import { OTHER_LOCALES, isLocale, pageMetadata } from "@/i18n/config";
import { getLocalEntry, listLocalEntries } from "@/lib/content";

type Props = { params: Promise<{ lang: string; slug: string }> };

export const revalidate = 60;
export const generateStaticParams = async () =>
  (await Promise.all(OTHER_LOCALES.map(async (lang) => (await listLocalEntries("blog", lang)).map((p) => ({ lang, slug: p.slug }))))).flat();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const post = await getLocalEntry("blog", lang, slug);
  if (!post) return {};
  const meta = pageMetadata(lang, `/blog/${slug}`, post.title, post.description);
  return { ...meta, openGraph: { ...meta.openGraph, type: "article", publishedTime: post.date, ...(post.cover ? { images: [post.cover] } : {}) } };
}

export default async function LocalizedBlogPostPage({ params }: Props) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  return <BlogArticle lang={lang} slug={slug} />;
}
