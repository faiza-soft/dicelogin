import type { Metadata } from "next";
import { GuidePage } from "@/features/site/pages/GuidePages";
import { pageMetadata } from "@/i18n/config";
import { GUIDE_PAGE } from "@/i18n/pages/guide";

export const metadata: Metadata = pageMetadata("en", "/antidetect-browser", GUIDE_PAGE.en.title, GUIDE_PAGE.en.description);

export default function AntidetectBrowser() {
  return <GuidePage lang="en" />;
}
