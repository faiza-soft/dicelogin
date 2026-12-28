import type { Metadata } from "next";
import HomePage from "@/features/site/pages/HomePage";
import { alternatesFor } from "@/i18n/config";

export const revalidate = 300;

export const metadata: Metadata = { alternates: alternatesFor("/", "en") };

export default function Home() {
  return <HomePage lang="en" />;
}
