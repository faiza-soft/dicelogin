import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import Picture from "@/components/site/Picture";
import ThemedImage from "@/components/site/ThemedImage";
import Faq from "@/components/site/Faq";
import SiteIcon from "@/components/site/SiteIcon";
import { CtaBand, SectionTitle } from "@/components/site/Section";
import { FAQ, FEATURES, USE_CASES } from "@/content/site";
import LaunchOffer from "@/features/site/LaunchOffer";
import { highlight } from "@/lib/highlight";
import { firstPaidDay, lastFreeDay } from "@/lib/launchOffer";
import { getPricing } from "@/lib/plans";
import JsonLd from "@/components/seo/JsonLd";
import { softwareLd } from "@/lib/seo";

const steps = [
  {
    n: "1",
    title: "Install DiceLogin",
    text: "Download the app for Windows, macOS or Linux and sign in with your free account.",
    image: "/images/how-install.jpg",
  },
  {
    n: "2",
    title: "Create profiles",
    text: "Make one or hundreds at once, each with its own fingerprint and proxy.",
    image: "/images/how-create.jpg",
  },
  {
    n: "3",
    title: "Open and work",
    text: "Each profile opens as its own browser — signed in where you left it.",
    image: "/images/how-open.jpg",
  },
];

const roles = [
  { role: "Owner", text: "Everything, including billing and the team." },
  { role: "Admin", text: "Manages profiles, groups, proxies and members." },
  { role: "Manager", text: "Creates and edits profiles in their groups." },
  { role: "Member", text: "Opens the profiles in their groups." },
];

const snippet = `const res = await fetch("http://127.0.0.1:17900/api/v1/browser/start", {
  method: "POST",
  headers: { Authorization: \`Bearer \${KEY}\`, "Content-Type": "application/json" },
  body: JSON.stringify({ profile_id: "PROFILE_ID" }),
});
const { data } = await res.json();
const browser = await puppeteer.connect({ browserWSEndpoint: data.ws_endpoint });`;

export const revalidate = 300;

export default async function HomePage() {
  const { plans, launchPromoUntil } = await getPricing();
  return (
    <>
      <JsonLd data={softwareLd(plans.map((p) => p.monthly))} />
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="bg-pips mask-fade pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 left-1/2 size-[640px] -translate-x-1/2 rounded-full bg-primary/[0.08] blur-3xl"
        />
        <div className="site-container relative pb-16 pt-16 text-center sm:pt-24">
          <Link
            href="/features/automation"
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <span className="rounded-full bg-primary-soft px-2 py-0.5 text-primary">
              New
            </span>
            {launchPromoUntil
              ? `Everything free until ${lastFreeDay(launchPromoUntil)}`
              : "Automate profiles with the Local API"}{" "}
            <ArrowRight size={12} />
          </Link>
          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-semibold leading-[1.1] text-foreground sm:text-6xl">
            Many accounts.{" "}
            <span className="text-primary">One clean browser</span> for each.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            DiceLogin runs separate browser profiles — each with its own
            cookies, sign-ins, proxy and settings — and lets your team share
            them without sharing passwords.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="btn-primary btn-lg">
              Start free
            </Link>
            <Link href="/download" className="btn-secondary btn-lg">
              Download the app
            </Link>
          </div>
          <p className="mt-4 text-xs text-subtle-foreground">
            {launchPromoUntil ? `Free until ${lastFreeDay(launchPromoUntil)} · no card needed` : "No card needed"}
          </p>
          <div className="mx-auto mt-14 max-w-5xl">
            <Picture
              src="/images/hero.jpg"
              alt="DiceLogin: a list of browser profiles, each opening as its own browser"
              width={1312}
              height={816}
              priority
            />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-border bg-card py-20">
        <div className="site-container">
          <SectionTitle eyebrow="How it works" title="Ready in three steps" />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((s) => (
              <div
                key={s.n}
                className="overflow-hidden rounded-xl border border-border bg-background"
              >
                <ThemedImage
                  src={s.image}
                  alt=""
                  width={1200}
                  height={896}
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="h-auto w-full border-b border-border"
                />
                <div className="p-6">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
                    {s.n}
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-foreground">
                    {s.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {s.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="site-container py-20">
        <SectionTitle
          eyebrow="Features"
          title="Everything to run accounts side by side"
          text="Built for people who sign in to many accounts every day — and the teams they work with."
        />
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <Link
              key={f.slug}
              href={`/features/${f.slug}`}
              className="group rounded-xl border border-border bg-card p-6 transition-colors hover:border-primary/40"
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <SiteIcon name={f.icon} />
              </span>
              <h3 className="mt-5 text-base font-semibold text-foreground">
                {f.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {f.summary}
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">
                Learn more{" "}
                <ArrowRight
                  size={14}
                  className="transition-transform group-hover:translate-x-0.5"
                />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Team */}
      <section className="border-y border-border bg-card py-20">
        <div className="site-container grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-sm font-semibold text-primary">For teams</p>
            <h2 className="mt-2 text-3xl font-semibold text-foreground sm:text-4xl">
              Share profiles, not passwords
            </h2>
            <p className="mt-4 text-muted-foreground">
              Invite people by email. Each person signs in with their own
              account and sees only the profile groups you give them. An open
              profile is locked to whoever is using it.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-foreground">
              {[
                "Roles and group access",
                "One person per profile at a time",
                "Audit log of every change",
                "Sign out lost devices",
              ].map((t) => (
                <li key={t} className="flex items-center gap-2.5">
                  <Check size={16} className="text-primary" /> {t}
                </li>
              ))}
            </ul>
            <Link href="/features/team" className="btn-secondary mt-8">
              Team features
            </Link>
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-background">
            {roles.map((r, i) => (
              <div
                key={r.role}
                className={
                  i ? "flex gap-4 border-t border-border p-5" : "flex gap-4 p-5"
                }
              >
                <span className="w-20 shrink-0 text-sm font-semibold text-foreground">
                  {r.role}
                </span>
                <span className="text-sm text-muted-foreground">{r.text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Automation */}
      <section className="site-container grid items-center gap-12 py-20 lg:grid-cols-2">
        <div className="order-2 lg:order-1">
          <div className="overflow-hidden rounded-xl border border-border bg-[var(--code-bg)]">
            <div className="flex items-center gap-1.5 border-b border-border bg-[var(--code-head)] px-4 py-2.5">
              <span className="size-2.5 rounded-full bg-border" />
              <span className="size-2.5 rounded-full bg-border" />
              <span className="size-2.5 rounded-full bg-border" />
              <span className="ml-2 font-mono text-xs text-muted-foreground">start-profile.js</span>
            </div>
            <div
              className="overflow-x-auto p-5 font-mono text-[12.5px] leading-6"
              dangerouslySetInnerHTML={{ __html: highlight(snippet, "js") }}
            />
          </div>
        </div>
        <div className="order-1 lg:order-2">
          <p className="text-sm font-semibold text-primary">Automation</p>
          <h2 className="mt-2 text-3xl font-semibold text-foreground sm:text-4xl">
            Your scripts, your profiles
          </h2>
          <p className="mt-4 text-muted-foreground">
            Start a profile from code and connect Puppeteer, Playwright or
            Selenium. The Local API runs only on your computer and needs your
            API key.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/docs/local-api" className="btn-secondary">
              Read the API docs
            </Link>
          </div>
        </div>
      </section>

      {/* Use cases */}
      <section className="border-y border-border bg-card py-20">
        <div className="site-container">
          <SectionTitle
            eyebrow="Use cases"
            title="Made for people who juggle accounts"
          />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {USE_CASES.map((u) => (
              <Link
                key={u.slug}
                href={`/use-cases/${u.slug}`}
                className="rounded-xl border border-border bg-background p-5 transition-colors hover:border-primary/40"
              >
                <SiteIcon name={u.icon} className="text-primary" />
                <h3 className="mt-4 text-sm font-semibold text-foreground">
                  {u.title}
                </h3>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                  {u.summary}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing teaser */}
      <section className="site-container py-20">
        {/* during the launch offer: the free offer, then the plans with their prices after it */}
        {launchPromoUntil && (
          <div className="mb-20">
            <LaunchOffer until={launchPromoUntil} />
          </div>
        )}
        {
          <>
            <SectionTitle
              eyebrow="Pricing"
              title={
                launchPromoUntil
                  ? `Plans from ${firstPaidDay(launchPromoUntil)}`
                  : "Every feature in every plan, for less"
              }
            />
            <div className="mx-auto mt-12 grid max-w-4xl gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className={
                    p.highlight
                      ? "rounded-xl border-2 border-primary bg-card p-5 text-center"
                      : "rounded-xl border border-border bg-card p-5 text-center"
                  }
                >
                  <p className="text-sm font-semibold text-foreground">
                    {p.name}
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-foreground">
                    ${p.monthly}
                    <span className="text-sm font-normal text-muted-foreground">
                      /mo
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {p.profiles.toLocaleString("en-US")} profiles
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-8 text-center">
              <Link href="/pricing" className="btn-secondary">
                Compare plans
              </Link>
            </div>
          </>
        }
      </section>

      {/* FAQ */}
      <section className="border-t border-border bg-card py-20">
        <div className="site-container max-w-3xl">
          <SectionTitle title="Questions" />
          <div className="mt-10">
            <Faq items={FAQ} />
          </div>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
