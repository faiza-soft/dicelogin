import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import SiteIcon from "@/components/site/SiteIcon";
import { CtaBand, PageHero } from "@/components/site/Section";
import { FEATURES } from "@/content/site";

export const metadata: Metadata = {
  title: "Antidetect browser features",
  description:
    "Separate browser profiles with their own fingerprints, a proxy per profile, team roles, automation and extensions — everything in DiceLogin.",
};

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        eyebrow="Features"
        title="Everything you need to run many accounts"
        text="Separate profiles, a proxy for each, safe sharing with your team and automation when you need it."
      />
      <div className="site-container space-y-6 py-16">
        {FEATURES.map((f) => (
          <section key={f.slug} id={f.slug} className="grid gap-8 rounded-2xl border border-border bg-card p-7 md:grid-cols-[1fr_1.4fr] md:p-10">
            <div>
              <span className="flex size-11 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <SiteIcon name={f.icon} size={22} />
              </span>
              <h2 className="mt-5 text-2xl font-semibold text-foreground">{f.title}</h2>
              <p className="mt-3 text-muted-foreground">{f.intro}</p>
              <Link href={`/features/${f.slug}`} className="btn-secondary mt-6">
                Details
              </Link>
            </div>
            <ul className="grid content-start gap-4 sm:grid-cols-2">
              {f.points.map((p) => (
                <li key={p.title} className="flex gap-3">
                  <Check size={16} className="mt-0.5 shrink-0 text-primary" />
                  <span>
                    <span className="block text-sm font-medium text-foreground">{p.title}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">{p.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <CtaBand />
    </>
  );
}
