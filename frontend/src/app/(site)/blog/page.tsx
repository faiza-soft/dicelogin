import type { Metadata } from "next";
import { BlogIndex } from "@/features/site/pages/ContentPages";
import { pageMetadata } from "@/i18n/config";
import { CONTENT_PAGE } from "@/i18n/pages/content";

const t = CONTENT_PAGE.en;
export const metadata: Metadata = pageMetadata("en", "/blog", t.blogTitle, t.blogDescription);

export const revalidate = 60;

export default function BlogPage() {
  return <BlogIndex lang="en" />;
}
