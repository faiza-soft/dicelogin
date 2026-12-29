import type { Metadata } from "next";
import { DocArticle } from "@/features/site/pages/ContentPages";
import { pageMetadata } from "@/i18n/config";
import { getLocalEntry, listLocalEntries } from "@/lib/content";

type Props = { params: Promise<{ slug: string }> };

// Admin → Content changes show within a minute
export const revalidate = 60;
export const generateStaticParams = async () => (await listLocalEntries("docs", "en")).map((d) => ({ slug: d.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const doc = await getLocalEntry("docs", "en", slug);
  return doc ? pageMetadata("en", `/docs/${slug}`, doc.title, doc.description) : {};
}

export default async function DocPage({ params }: Props) {
  return <DocArticle lang="en" slug={(await params).slug} />;
}
