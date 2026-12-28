import type { Metadata } from "next";
import { ComparePage, compareMeta } from "@/features/site/pages/ComparePages";
import { COMPETITORS } from "@/content/compare";
import { pageMetadata } from "@/i18n/config";

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 300;
export const dynamicParams = false;
export const generateStaticParams = () => COMPETITORS.map((c) => ({ slug: c.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const m = compareMeta("en", slug);
  return m ? pageMetadata("en", `/compare/${slug}`, m.title, m.description) : {};
}

export default async function Compare({ params }: Props) {
  const { slug } = await params;
  return <ComparePage lang="en" slug={slug} />;
}
