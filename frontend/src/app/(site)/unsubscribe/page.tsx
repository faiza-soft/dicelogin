import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHero } from "@/components/site/Section";
import UnsubscribeForm from "@/features/site/UnsubscribeForm";

export const metadata: Metadata = {
  title: "Unsubscribe",
  description: "Stop DiceLogin news emails.",
  robots: { index: false, follow: false },
};

export default function UnsubscribePage() {
  return (
    <>
      <PageHero eyebrow="Emails" title="Unsubscribe" text="Stop getting news and offers from DiceLogin." />
      <section className="site-container max-w-xl py-14">
        <Suspense>
          <UnsubscribeForm />
        </Suspense>
      </section>
    </>
  );
}
