import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import JsonLd from "@/components/seo/JsonLd";
import { breadcrumbLd } from "@/lib/seo";
import { ArrowRight } from "lucide-react";
import SiteIcon from "@/components/site/SiteIcon";
import { CtaBand, PageHero } from "@/components/site/Section";
import Picture from "@/components/site/Picture";
import AppShot from "@/components/site/AppShot";
import { FEATURE_IMAGES, FEATURE_SHOTS } from "@/content/images";
import { FEATURES } from "@/content/site";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => FEATURES.map((f) => ({ slug: f.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const f = FEATURES.find((x) => x.slug === slug);
  return f ? { title: f.title, description: f.summary } : {};
}

export default async function FeaturePage({ params }: Props) {
  const { slug } = await params;
  const feature = FEATURES.find((f) => f.slug === slug);
  if (!feature) notFound();
  const others = FEATURES.filter((f) => f.slug !== slug).slice(0, 3);

  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Features", path: "/features" }, { name: feature.title, path: `/features/${slug}` }])} />
      <PageHero eyebrow="Features" title={feature.title} text={feature.intro}>
        <Link href="/signup" className="btn-primary btn-lg">
          Try it free
        </Link>
      </PageHero>
      {FEATURE_IMAGES[feature.slug] && (
        <section className="site-container pt-16">
          <Picture src={FEATURE_IMAGES[feature.slug]} alt={feature.title} priority className="mx-auto max-w-5xl" />
        </section>
      )}
      <section className="site-container py-16">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {feature.points.map((p) => (
            <div key={p.title} className="rounded-xl border border-border bg-card p-6">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <SiteIcon name={feature.icon} size={18} />
              </span>
              <h2 className="mt-4 text-base font-semibold text-foreground">{p.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{p.text}</p>
            </div>
          ))}
        </div>
      </section>
      {FEATURE_SHOTS[feature.slug] && (
        <section className="site-container pb-16">
          <h2 className="text-center text-2xl font-semibold text-foreground">In the app</h2>
          <AppShot name={FEATURE_SHOTS[feature.slug]} alt={`${feature.title} in the DiceLogin app`} className="mx-auto mt-8 max-w-5xl" />
        </section>
      )}
      <section className="border-t border-border bg-card py-16">
        <div className="site-container">
          <h2 className="text-xl font-semibold text-foreground">More features</h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {others.map((f) => (
              <Link key={f.slug} href={`/features/${f.slug}`} className="group rounded-xl border border-border bg-background p-5 hover:border-primary/40">
                <SiteIcon name={f.icon} className="text-primary" />
                <h3 className="mt-3 text-sm font-semibold text-foreground">{f.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{f.summary}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
                  Learn more <ArrowRight size={14} />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
