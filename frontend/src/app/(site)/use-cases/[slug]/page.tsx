import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import JsonLd from "@/components/seo/JsonLd";
import { breadcrumbLd } from "@/lib/seo";
import { Check } from "lucide-react";
import { CtaBand, PageHero } from "@/components/site/Section";
import Picture from "@/components/site/Picture";
import { USE_CASE_IMAGES } from "@/content/images";
import { FEATURES, USE_CASES } from "@/content/site";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => USE_CASES.map((u) => ({ slug: u.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const u = USE_CASES.find((x) => x.slug === slug);
  return u ? { title: `DiceLogin for ${u.title.toLowerCase()}`, description: u.summary } : {};
}

export default async function UseCasePage({ params }: Props) {
  const { slug } = await params;
  const useCase = USE_CASES.find((u) => u.slug === slug);
  if (!useCase) notFound();

  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Use cases", path: "/use-cases" }, { name: useCase.title, path: `/use-cases/${slug}` }])} />
      <PageHero eyebrow="Use cases" title={useCase.title} text={useCase.intro}>
        <Link href="/signup" className="btn-primary btn-lg">
          Start free
        </Link>
      </PageHero>
      {USE_CASE_IMAGES[useCase.slug] && (
        <section className="site-container pt-16">
          <Picture src={USE_CASE_IMAGES[useCase.slug]} alt={useCase.title} priority className="mx-auto max-w-5xl" />
        </section>
      )}
      <section className="site-container grid gap-12 py-16 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <h2 className="text-2xl font-semibold text-foreground">How it helps</h2>
          <ul className="mt-6 space-y-4">
            {useCase.how.map((h) => (
              <li key={h} className="flex gap-3 text-foreground">
                <Check size={18} className="mt-0.5 shrink-0 text-primary" />
                {h}
              </li>
            ))}
          </ul>
          <p className="mt-8 rounded-lg border border-border bg-muted/50 p-4 text-sm text-muted-foreground">
            Follow the rules of every site you use. DiceLogin must not be used for fraud, spam or to get around a ban — see
            the{" "}
            <Link href="/acceptable-use" className="font-medium text-primary hover:underline">
              Acceptable Use Policy
            </Link>
            .
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {FEATURES.slice(0, 4).map((f) => (
            <Link key={f.slug} href={`/features/${f.slug}`} className="rounded-xl border border-border bg-card p-5 hover:border-primary/40">
              <h3 className="text-sm font-semibold text-foreground">{f.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{f.summary}</p>
            </Link>
          ))}
        </div>
      </section>
      <CtaBand />
    </>
  );
}
