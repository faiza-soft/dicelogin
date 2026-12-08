import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Minus } from "lucide-react";
import JsonLd from "@/components/seo/JsonLd";
import Faq from "@/components/site/Faq";
import { CtaBand, PageHero } from "@/components/site/Section";
import { COMPETITORS } from "@/content/compare";
import { CompareSources, CompareTable, diceFacts } from "@/features/site/compare";
import { getPricing } from "@/lib/plans";
import { breadcrumbLd } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 300;
export const dynamicParams = false;
export const generateStaticParams = () => COMPETITORS.map((c) => ({ slug: c.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = COMPETITORS.find((x) => x.slug === slug);
  return c
    ? {
        title: `DiceLogin vs ${c.name} — ${/^[AEIOU]/.test(c.name) ? "an" : "a"} ${c.name} alternative for teams`,
        description: `${c.summary} Prices, team members, engines and automation side by side.`,
      }
    : {};
}

export default async function ComparePage({ params }: Props) {
  const { slug } = await params;
  const c = COMPETITORS.find((x) => x.slug === slug);
  if (!c) notFound();
  const pricing = await getPricing();
  const dice = diceFacts(pricing);
  const others = COMPETITORS.filter((x) => x.slug !== slug);

  const faq = [
    {
      q: `Is DiceLogin a good ${c.name} alternative?`,
      a: `For most people who run many accounts — on their own or as a team — yes: it costs less, includes team members and automation in its plans, and offers both a Chromium and a Firefox engine. ${c.name} is the better fit if you need ${c.fitIf}.`,
    },
    {
      q: `Can I move my profiles from ${c.name} to DiceLogin?`,
      a: "Yes. Export cookies from your current profiles and import them into DiceLogin profiles (JSON or Netscape format), add your proxies in bulk, and create many profiles at once from a template. The docs show each step.",
    },
    {
      q: "Is there a free trial?",
      a: pricing.launchPromoUntil
        ? `During the launch offer everything is free, with unlimited profiles, until ${dice.free.replace(/^.*until /, "")}. No payment details needed.`
        : "Create a free account and look around; profiles need a plan. Plans can be changed any time.",
    },
  ];

  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Compare", path: "/compare" }, { name: `DiceLogin vs ${c.name}`, path: `/compare/${slug}` }])} />
      <PageHero eyebrow="Compare" title={`DiceLogin vs ${c.name}`} text={c.summary}>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/signup" className="btn-primary btn-lg">
            Try DiceLogin free
          </Link>
          <Link href="/pricing" className="btn-secondary btn-lg">
            See pricing
          </Link>
        </div>
      </PageHero>

      <section className="site-container max-w-5xl py-16">
        <h2 className="text-2xl font-semibold text-foreground">Side by side</h2>
        <div className="mt-6">
          <CompareTable dice={dice} others={[c]} />
        </div>
        <div className="mt-4">
          <CompareSources others={[c]} />
        </div>
      </section>

      <section className="site-container grid max-w-5xl gap-6 pb-16 md:grid-cols-2">
        <div className="rounded-xl border border-primary/30 bg-card p-6">
          <h2 className="text-lg font-semibold text-foreground">Choose DiceLogin if you want</h2>
          <ul className="mt-4 space-y-3">
            {c.weDoBetter.map((t) => (
              <li key={t} className="flex gap-3 text-sm text-foreground">
                <Check size={17} className="mt-0.5 shrink-0 text-primary" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-foreground">Choose {c.name} if you need</h2>
          <ul className="mt-4 space-y-3">
            {c.theyDoBetter.map((t) => (
              <li key={t} className="flex gap-3 text-sm text-muted-foreground">
                <Minus size={17} className="mt-0.5 shrink-0" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="site-container max-w-3xl pb-8">
        <h2 className="text-2xl font-semibold text-foreground">Questions</h2>
        <div className="mt-6">
          <Faq items={faq} />
        </div>
        <p className="mt-8 text-sm text-muted-foreground">
          Also compare:{" "}
          {others.map((o, i) => (
            <span key={o.slug}>
              {i > 0 && " · "}
              <Link href={`/compare/${o.slug}`} className="font-medium text-primary hover:underline">
                DiceLogin vs {o.name}
              </Link>
            </span>
          ))}{" "}
          ·{" "}
          <Link href="/compare" className="font-medium text-primary hover:underline">
            all at once
          </Link>
        </p>
      </section>
      <CtaBand title={`Switch from ${c.name} in an afternoon`} text="Import your cookies and proxies, create profiles from a template, and invite your team." />
    </>
  );
}
