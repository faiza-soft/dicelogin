import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import JsonLd from "@/components/seo/JsonLd";
import Faq from "@/components/site/Faq";
import { CtaBand, PageHero } from "@/components/site/Section";
import { COMPETITORS, SYSTEMS_SEO } from "@/content/compare";
import OsIcon from "@/features/site/OsIcon";
import type { Os } from "@/lib/platforms";
import { breadcrumbLd } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return SYSTEMS_SEO.map((s) => ({ os: s.slug }));
}

const find = (slug: string) => SYSTEMS_SEO.find((s) => s.slug === slug);

export async function generateMetadata({ params }: { params: Promise<{ os: string }> }): Promise<Metadata> {
  const s = find((await params).os);
  if (!s) return {};
  return {
    title: s.title,
    description: s.intro,
  };
}

export default async function SystemPage({ params }: { params: Promise<{ os: string }> }) {
  const s = find((await params).os);
  if (!s) notFound();
  const others = SYSTEMS_SEO.filter((o) => o.slug !== s.slug);

  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: "Antidetect browser", path: "/antidetect-browser" },
          { name: s.name, path: `/antidetect-browser/${s.slug}` },
        ])}
      />
      <PageHero eyebrow={`DiceLogin for ${s.name}`} title={s.title} text={s.intro}>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={`/download#${s.downloadAnchor}`} className="btn-primary btn-lg">
            <OsIcon os={s.slug as Os} size={18} />
            Download for {s.name}
          </Link>
          <Link href="/features" className="btn-secondary btn-lg">
            See all features
          </Link>
        </div>
      </PageHero>

      <section className="site-container py-16">
        <div className="grid gap-5 md:grid-cols-3">
          {s.points.map((p) => (
            <div key={p.title} className="rounded-xl border border-border bg-card p-6">
              <h2 className="font-semibold text-foreground">{p.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="site-container max-w-3xl pb-8">
        <h2 className="text-2xl font-semibold text-foreground">Questions</h2>
        <div className="mt-6">
          <Faq items={s.faq} />
        </div>
        <div className="mt-10 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="font-medium text-foreground">Other systems</p>
            <ul className="mt-2 space-y-1">
              {others.map((o) => (
                <li key={o.slug}>
                  <Link href={`/antidetect-browser/${o.slug}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                    {o.title} <ArrowRight size={14} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-medium text-foreground">Compare</p>
            <ul className="mt-2 space-y-1">
              {COMPETITORS.map((c) => (
                <li key={c.slug}>
                  <Link href={`/compare/${c.slug}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                    DiceLogin vs {c.name} <ArrowRight size={14} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
