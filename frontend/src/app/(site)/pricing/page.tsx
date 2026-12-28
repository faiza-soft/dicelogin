import type { Metadata } from "next";
import PricingPage from "@/features/site/pages/PricingPage";
import { pageMetadata } from "@/i18n/config";
import { PRICING_PAGE } from "@/i18n/pages/pricing";

export const revalidate = 300;

export const metadata: Metadata = pageMetadata("en", "/pricing", PRICING_PAGE.en.title, PRICING_PAGE.en.description);

export default function Pricing() {
  return <PricingPage lang="en" />;
}
