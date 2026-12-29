import type { Metadata } from "next";
import { BlogArticle } from "@/features/site/pages/ContentPages";
import { pageMetadata } from "@/i18n/config";
import { getLocalEntry, listLocalEntries } from "@/lib/content";

type Props = { params: Promise<{ slug: string }> };

// Admin → Content changes show within a minute
export const revalidate = 60;
export const generateStaticParams = async () => (await listLocalEntries("blog", "en")).map((p) => ({ slug: p.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getLocalEntry("blog", "en", slug);
  if (!post) return {};
  const meta = pageMetadata("en", `/blog/${slug}`, post.title, post.description);
  return { ...meta, openGraph: { ...meta.openGraph, type: "article", publishedTime: post.date, ...(post.cover ? { images: [post.cover] } : {}) } };
}

export default async function BlogPostPage({ params }: Props) {
  return <BlogArticle lang="en" slug={(await params).slug} />;
}
