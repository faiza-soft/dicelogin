import type { Metadata } from "next";
import Link from "next/link";
import Picture from "@/components/site/Picture";
import { PageHero } from "@/components/site/Section";
import AbuseForm from "@/features/site/AbuseForm";

export const metadata: Metadata = {
  title: "Report abuse",
  description: "Tell us if DiceLogin is being used for fraud, spam or to harm someone.",
};

export default function ReportAbusePage() {
  return (
    <>
      <PageHero
        eyebrow="Trust and safety"
        title="Report abuse"
        text="DiceLogin must not be used for fraud, spam or to harm anyone. If you see it happen, tell us."
      />
      <section className="site-container pt-12">
        <Picture src="/images/report-abuse.jpg" alt="" width={1568} height={672} priority className="mx-auto max-w-4xl" />
      </section>
      <section className="site-container max-w-2xl py-14">
        <AbuseForm />
        <p className="mt-6 text-sm text-muted-foreground">
          Read what isn&apos;t allowed in our{" "}
          <Link href="/acceptable-use" className="font-medium text-primary hover:underline">
            Acceptable Use Policy
          </Link>
          .
        </p>
      </section>
    </>
  );
}
