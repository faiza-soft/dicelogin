import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import JsonLd from "@/components/seo/JsonLd";
import Faq from "@/components/site/Faq";
import OsIcon from "@/features/site/OsIcon";
import { CtaBand, PageHero, SectionTitle } from "@/components/site/Section";
import { COMPETITORS, SYSTEMS_SEO } from "@/content/compare";
import type { Os } from "@/lib/platforms";
import { breadcrumbLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "What is an antidetect browser? How it works and what it's for",
  description:
    "An antidetect browser runs many browser profiles, each with its own fingerprint, proxy and cookies, so your accounts stay apart. How it works, what it's for, and how to choose one.",
};

const SIGNALS = [
  { title: "Fingerprint", text: "User agent and Client Hints, screen, processor cores, languages, time zone, and — with extra protection — canvas, WebGL, audio and more." },
  { title: "Network", text: "Its own proxy, with the time zone, location and language set to match the proxy's country, and WebRTC kept from showing your real IP." },
  { title: "Storage", text: "Its own cookies, logins, history and extensions — nothing shared with your other profiles or your everyday browser." },
];

const USES = [
  "Agencies and freelancers running the social media or ad accounts of many clients",
  "Online sellers with a store on several marketplaces",
  "Affiliate and growth teams testing offers in different regions",
  "QA and support teams checking how a site looks from other countries and devices",
  "Anyone who wants work and personal accounts kept fully apart",
];

const faq = [
  {
    q: "Is an antidetect browser legal?",
    a: "Yes — it's a browser with separate profiles. What matters is how it's used: follow the rules of the sites you use. DiceLogin must not be used for fraud, spam or to get around a ban (see our Acceptable Use Policy).",
  },
  {
    q: "Is it the same as incognito mode or a VPN?",
    a: "No. Incognito only forgets cookies when you close it, and a VPN only changes your IP. Sites can still recognise the same device from its fingerprint. An antidetect browser gives each profile its own fingerprint, IP and storage that stay the same every time you open it.",
  },
  {
    q: "Do I need proxies?",
    a: "To make each profile look like a different person on the network, yes — one proxy per profile. DiceLogin checks each proxy, shows its country, and sets the profile's time zone and language to match.",
  },
  {
    q: "Can my team use the same profiles?",
    a: "Yes. Invite people, give them access to groups of profiles, and they open them without ever seeing the passwords. A profile open on one computer is locked on the others.",
  },
];

export default function AntidetectBrowserPage() {
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Antidetect browser", path: "/antidetect-browser" }])} />
      <PageHero
        eyebrow="Guide"
        title="What is an antidetect browser?"
        text="A browser that runs many separate profiles. Each one looks to websites like a different computer — its own fingerprint, IP address and cookies — so your accounts stay apart."
      >
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/download" className="btn-primary btn-lg">
            Download DiceLogin
          </Link>
          <Link href="/check" className="btn-secondary btn-lg">
            Test your browser
          </Link>
        </div>
      </PageHero>

      <section className="site-container py-16">
        <SectionTitle
          title="How sites tell visitors apart"
          text="Cookies are only the start. Sites also read dozens of details about your device and network. An antidetect browser gives every profile its own set, and keeps it the same every time."
        />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {SIGNALS.map((s) => (
            <div key={s.title} className="rounded-xl border border-border bg-card p-6">
              <h3 className="font-semibold text-foreground">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
            </div>
          ))}
        </div>
        <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-muted-foreground">
          The values have to agree with each other: a profile with a German proxy but a US time zone stands out more than one
          with no changes at all. DiceLogin sets them together, and its{" "}
          <Link href="/check" className="font-medium text-primary hover:underline">
            fingerprint check
          </Link>{" "}
          shows what a site sees.
        </p>
      </section>

      <section className="border-y border-border bg-card py-16">
        <div className="site-container grid gap-12 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold text-foreground">What people use it for</h2>
            <ul className="mt-6 space-y-3">
              {USES.map((u) => (
                <li key={u} className="flex gap-3 text-foreground">
                  <Check size={18} className="mt-0.5 shrink-0 text-primary" />
                  {u}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-muted-foreground">
              More in{" "}
              <Link href="/use-cases" className="font-medium text-primary hover:underline">
                use cases
              </Link>
              .
            </p>
          </div>
          <div>
            <h2 className="text-2xl font-semibold text-foreground">What to look for in one</h2>
            <ul className="mt-6 space-y-3 text-foreground">
              <li><strong>More than one engine.</strong> If every profile is Chromium, they share its quirks. DiceLogin has DiceCore (Chromium) and DiceFox (Firefox).</li>
              <li><strong>Fingerprints that agree.</strong> System, user agent, time zone and language set together, not at random.</li>
              <li><strong>Team features.</strong> Roles, access by group, and profiles locked while someone uses them.</li>
              <li><strong>Automation.</strong> An API and support for Puppeteer, Playwright or Selenium.</li>
              <li><strong>A fair price per profile</strong> — see the{" "}
                <Link href="/compare" className="font-medium text-primary hover:underline">comparison</Link>.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="site-container py-16">
        <SectionTitle title="DiceLogin on your system" />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {SYSTEMS_SEO.map((s) => (
            <Link key={s.slug} href={`/antidetect-browser/${s.slug}`} className="group rounded-xl border border-border bg-card p-6 hover:border-primary/40">
              <OsIcon os={s.slug as Os} size={22} className="text-foreground" />
              <h3 className="mt-4 font-semibold text-foreground">{s.title}</h3>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
                Read more <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
        <p className="mt-8 text-center text-sm text-muted-foreground">
          Comparing products?{" "}
          {COMPETITORS.map((c, i) => (
            <span key={c.slug}>
              {i > 0 && " · "}
              <Link href={`/compare/${c.slug}`} className="font-medium text-primary hover:underline">
                DiceLogin vs {c.name}
              </Link>
            </span>
          ))}
        </p>
      </section>

      <section className="site-container max-w-3xl pb-8">
        <h2 className="text-2xl font-semibold text-foreground">Questions</h2>
        <div className="mt-6">
          <Faq items={faq} />
        </div>
      </section>
      <CtaBand />
    </>
  );
}
