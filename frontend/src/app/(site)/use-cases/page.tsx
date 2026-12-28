import type { Metadata } from "next";
import { UseCasesPage } from "@/features/site/pages/UseCasesPage";
import { pageMetadata } from "@/i18n/config";
import { USE_CASES_PAGE } from "@/i18n/pages/useCases";

export const metadata: Metadata = pageMetadata("en", "/use-cases", USE_CASES_PAGE.en.title, USE_CASES_PAGE.en.description);

export default function UseCases() {
  return <UseCasesPage lang="en" />;
}
