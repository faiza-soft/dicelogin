import type { Metadata } from "next";
import { FeaturePage, featureMeta } from "@/features/site/pages/FeaturesPage";
import { FEATURES } from "@/content/site";
import { pageMetadata } from "@/i18n/config";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => FEATURES.map((f) => ({ slug: f.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const f = featureMeta("en", slug);
  return f ? pageMetadata("en", `/features/${slug}`, f.title, f.summary) : {};
}

export default async function Feature({ params }: Props) {
  const { slug } = await params;
  return <FeaturePage lang="en" slug={slug} />;
}
