import type { Metadata } from "next";
import { UseCasePage, caseMeta } from "@/features/site/pages/UseCasesPage";
import { USE_CASES } from "@/content/site";
import { pageMetadata } from "@/i18n/config";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => USE_CASES.map((u) => ({ slug: u.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const u = caseMeta("en", slug);
  return u ? pageMetadata("en", `/use-cases/${slug}`, u.title, u.summary) : {};
}

export default async function UseCase({ params }: Props) {
  const { slug } = await params;
  return <UseCasePage lang="en" slug={slug} />;
}
