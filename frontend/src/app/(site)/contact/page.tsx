import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, LifeBuoy, Mail } from "lucide-react";
import { PageHero } from "@/components/site/Section";
import Picture from "@/components/site/Picture";
import { getSiteSettings } from "@/lib/siteSettings";
import { Suspense } from "react";
import CustomPlanForm from "@/features/site/CustomPlanForm";

export const metadata: Metadata = { title: "Contact", description: "Get help or talk to the DiceLogin team." };

export default async function ContactPage() {
  const { contactEmail } = await getSiteSettings();
  return (
    <>
      <PageHero eyebrow="Contact" title="We're here to help" text="Questions about DiceLogin, your plan or your team — get in touch." />
      <section className="site-container pt-16">
        <Picture src="/images/support.jpg" alt="" width={1568} height={672} priority className="mx-auto max-w-5xl" />
      </section>
      <section className="site-container grid gap-5 py-16 md:grid-cols-3">
        <a href={`mailto:${contactEmail}`} className="rounded-xl border border-border bg-card p-6 hover:border-primary/40">
          <Mail size={20} className="text-primary" />
          <h2 className="mt-4 font-semibold text-foreground">Email us</h2>
          <p className="mt-2 text-sm text-muted-foreground">{contactEmail}</p>
          <p className="mt-1 text-xs text-subtle-foreground">We usually answer within one business day.</p>
        </a>
        <Link href="/account/support" className="rounded-xl border border-border bg-card p-6 hover:border-primary/40">
          <LifeBuoy size={20} className="text-primary" />
          <h2 className="mt-4 font-semibold text-foreground">Support ticket</h2>
          <p className="mt-2 text-sm text-muted-foreground">Signed in? Open a ticket from your account and follow the answer there.</p>
        </Link>
        <Link href="/docs" className="rounded-xl border border-border bg-card p-6 hover:border-primary/40">
          <BookOpen size={20} className="text-primary" />
          <h2 className="mt-4 font-semibold text-foreground">Documentation</h2>
          <p className="mt-2 text-sm text-muted-foreground">Guides for profiles, proxies, teams and the Local API.</p>
        </Link>
      </section>
      <section id="custom" className="site-container max-w-3xl scroll-mt-24 pb-16">
        <h2 className="text-2xl font-semibold text-foreground">Need a Custom plan?</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          More profiles or team members than our plans go to? Tell us your size and we&apos;ll send you a price made for it — with storage, API limits and payment
          terms to suit you.
        </p>
        <div className="mt-6">
          <Suspense>
            <CustomPlanForm />
          </Suspense>
        </div>
      </section>
      <section className="site-container pb-20">
        <p className="rounded-lg border border-border bg-muted/50 p-4 text-sm text-muted-foreground">
          Seen DiceLogin used for fraud, spam or to harm someone?{" "}
          <Link href="/report-abuse" className="font-medium text-primary hover:underline">
            Report abuse
          </Link>
          .
        </p>
      </section>
    </>
  );
}
