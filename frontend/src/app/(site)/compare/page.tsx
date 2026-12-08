import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import JsonLd from "@/components/seo/JsonLd";
import { CtaBand, PageHero } from "@/components/site/Section";
import { COMPETITORS } from "@/content/compare";
import { CompareSources, CompareTable, diceFacts } from "@/features/site/compare";
import { getPricing } from "@/lib/plans";
import { breadcrumbLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Antidetect browser comparison — DiceLogin vs Multilogin, GoLogin and AdsPower",
  description:
    "Compare antidetect browsers: prices for 300 and 1,000 profiles, team members, browser engines, systems and automation — DiceLogin, Multilogin, GoLogin and AdsPower.",
};

export const revalidate = 300;

export default async function CompareHub() {
  const dice = diceFacts(await getPricing());
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Compare", path: "/compare" }])} />
      <PageHero
        eyebrow="Compare"
        title="Antidetect browsers compared"
        text="What you get for your money from DiceLogin, Multilogin, GoLogin and AdsPower — and where each one is the better choice."
      />
      <section className="site-container py-16">
        <CompareTable dice={dice} others={COMPETITORS} />
        <div className="mt-4 max-w-4xl">
          <CompareSources others={COMPETITORS} />
        </div>
      </section>
      <section className="site-container grid gap-5 pb-8 md:grid-cols-3">
        {COMPETITORS.map((c) => (
          <Link key={c.slug} href={`/compare/${c.slug}`} className="group rounded-xl border border-border bg-card p-6 hover:border-primary/40">
            <h2 className="font-semibold text-foreground">DiceLogin vs {c.name}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{c.summary}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">
              Read the comparison <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </section>
      <CtaBand />
    </>
  );
}
