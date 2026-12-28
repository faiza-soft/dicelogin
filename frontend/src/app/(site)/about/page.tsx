import type { Metadata } from "next";
import { AboutPage } from "@/features/site/pages/CompanyPages";
import { pageMetadata } from "@/i18n/config";
import { COMPANY_PAGES } from "@/i18n/pages/company";

const t = COMPANY_PAGES.en.about;
export const metadata: Metadata = pageMetadata("en", "/about", t.title, t.description);

export default function Page() {
  return <AboutPage lang="en" />;
}
