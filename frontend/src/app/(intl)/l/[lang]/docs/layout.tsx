import { notFound } from "next/navigation";
import { DocsShell } from "@/features/site/pages/ContentPages";
import { isLocale, type LangParams } from "@/i18n/config";

export const revalidate = 60;

export default async function LocalizedDocsLayout({ params, children }: LangParams & { children: React.ReactNode }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <DocsShell lang={lang}>{children}</DocsShell>;
}
