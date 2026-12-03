import type { Metadata } from "next";
import { CtaBand, PageHero } from "@/components/site/Section";
import Picture from "@/components/site/Picture";

export const metadata: Metadata = { title: "About", description: "Why we build DiceLogin." };

const values = [
  { title: "Honest software", text: "We describe what DiceLogin does today — no promises it can't keep." },
  { title: "Your data is yours", text: "Passwords, cookies and proxy passwords are stored encrypted. We never sell your data." },
  { title: "Used responsibly", text: "DiceLogin is for managing accounts you're allowed to manage. We close accounts used for fraud or abuse." },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About"
        title="Built for people who live in many accounts"
        text="Sellers, marketers, agencies and support teams sign in to dozens of accounts every day. DiceLogin keeps each one in its own clean browser and makes sharing them with a team safe."
      />
      <section className="site-container pt-16">
        <Picture src="/images/about.jpg" alt="The DiceLogin team at work" width={1568} height={672} priority className="mx-auto max-w-5xl" />
      </section>
      <section className="site-container grid gap-5 py-16 md:grid-cols-3">
        {values.map((v) => (
          <div key={v.title} className="rounded-xl border border-border bg-card p-6">
            <h2 className="font-semibold text-foreground">{v.title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{v.text}</p>
          </div>
        ))}
      </section>
      <CtaBand />
    </>
  );
}
