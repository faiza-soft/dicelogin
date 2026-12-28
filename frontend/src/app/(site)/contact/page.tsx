import type { Metadata } from "next";
import { ContactPage } from "@/features/site/pages/CompanyPages";
import { pageMetadata } from "@/i18n/config";
import { COMPANY_PAGES } from "@/i18n/pages/company";

const t = COMPANY_PAGES.en.contact;
export const metadata: Metadata = pageMetadata("en", "/contact", t.title, t.description);

export default function Page() {
  return <ContactPage lang="en" />;
}
