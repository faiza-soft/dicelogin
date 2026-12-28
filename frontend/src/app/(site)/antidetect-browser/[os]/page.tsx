import type { Metadata } from "next";
import { SystemPage, systemMeta } from "@/features/site/pages/GuidePages";
import { SYSTEMS_SEO } from "@/content/compare";
import { pageMetadata } from "@/i18n/config";

type Props = { params: Promise<{ os: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => SYSTEMS_SEO.map((s) => ({ os: s.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { os } = await params;
  const s = systemMeta("en", os);
  return s ? pageMetadata("en", `/antidetect-browser/${os}`, s.title, s.intro) : {};
}

export default async function System({ params }: Props) {
  const { os } = await params;
  return <SystemPage lang="en" slug={os} />;
}
