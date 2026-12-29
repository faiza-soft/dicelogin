import type { Metadata } from "next";
import { DocsHome } from "@/features/site/pages/ContentPages";
import { pageMetadata } from "@/i18n/config";
import { CONTENT_PAGE } from "@/i18n/pages/content";

const t = CONTENT_PAGE.en;
export const metadata: Metadata = pageMetadata("en", "/docs", t.docsTitle, t.docsDescription);

export const revalidate = 60;

export default function DocsPage() {
  return <DocsHome lang="en" />;
}
