import type { Metadata } from "next";
import { FeaturesPage } from "@/features/site/pages/FeaturesPage";
import { pageMetadata } from "@/i18n/config";
import { FEATURES_PAGE } from "@/i18n/pages/features";

export const metadata: Metadata = pageMetadata("en", "/features", FEATURES_PAGE.en.title, FEATURES_PAGE.en.description);

export default function Features() {
  return <FeaturesPage lang="en" />;
}
