import type { Metadata } from "next";
import { notFound } from "next/navigation";
import HomePage from "@/features/site/pages/HomePage";
import { alternatesFor, isLocale, type LangParams } from "@/i18n/config";
import { messages } from "@/i18n/messages";

export const revalidate = 300;

export async function generateMetadata({ params }: LangParams): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = messages(lang).home;
  return { title: { absolute: t.title }, description: t.description, alternates: alternatesFor("/", lang), openGraph: { title: t.title, description: t.description } };
}

export default async function LocalizedHome({ params }: LangParams) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <HomePage lang={lang} />;
}
