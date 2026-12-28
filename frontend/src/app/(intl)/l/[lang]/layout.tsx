import { notFound } from "next/navigation";
import SiteHeader from "@/components/site/SiteHeader";
import SiteFooter from "@/components/site/SiteFooter";
import JsonLd from "@/components/seo/JsonLd";
import { organizationLd, websiteLd } from "@/lib/seo";
import { LOCALE_TAGS, OTHER_LOCALES, isLocale, type LangParams } from "@/i18n/config";
import { headerWords } from "@/i18n/words";

// The website in another language: /ru, /zh … (next.config rewrites them here, to /l/ru …)
export const dynamicParams = false;
export const generateStaticParams = () => OTHER_LOCALES.map((lang) => ({ lang }));

export default async function LocalizedLayout({ children, params }: LangParams & { children: React.ReactNode }) {
  const { lang } = await params;
  if (!isLocale(lang) || lang === "en") notFound();
  return (
    <div lang={LOCALE_TAGS[lang]} className="flex flex-1 flex-col">
      <JsonLd data={[organizationLd(), websiteLd()]} />
      <SiteHeader lang={lang} words={headerWords(lang)} />
      <main className="flex-1">{children}</main>
      <SiteFooter lang={lang} />
    </div>
  );
}
