import type { Metadata } from "next";
import { CompareHub } from "@/features/site/pages/ComparePages";
import { pageMetadata } from "@/i18n/config";
import { COMPARE_PAGE } from "@/i18n/pages/compare";

export const metadata: Metadata = pageMetadata("en", "/compare", COMPARE_PAGE.en.hubTitle, COMPARE_PAGE.en.hubDescription);

export const revalidate = 300;

export default function Compare() {
  return <CompareHub lang="en" />;
}
