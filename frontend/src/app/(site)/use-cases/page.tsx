import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import SiteIcon from "@/components/site/SiteIcon";
import { CtaBand, PageHero } from "@/components/site/Section";
import { USE_CASES } from "@/content/site";

export const metadata: Metadata = {
  title: "Multi-accounting use cases",
  description:
    "How sellers, social media teams, ad operations, affiliates and agencies run many accounts safely with DiceLogin.",
};

export default function UseCasesPage() {
  return (
    <>
      <PageHero eyebrow="Use cases" title="Built for people who manage many accounts" text="See how different teams keep their accounts separate and organised." />
      <div className="site-container grid gap-5 py-16 md:grid-cols-2">
        {USE_CASES.map((u) => (
          <Link key={u.slug} href={`/use-cases/${u.slug}`} className="group rounded-2xl border border-border bg-card p-7 hover:border-primary/40">
            <span className="flex size-11 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <SiteIcon name={u.icon} size={22} />
            </span>
            <h2 className="mt-5 text-xl font-semibold text-foreground">{u.title}</h2>
            <p className="mt-2 text-muted-foreground">{u.summary}</p>
            <span className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-primary">
              Read more <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
      <CtaBand />
    </>
  );
}
