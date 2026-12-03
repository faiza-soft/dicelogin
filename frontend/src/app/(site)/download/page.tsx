import type { Metadata } from "next";
import Link from "next/link";
import { Monitor, RefreshCw, ShieldCheck } from "lucide-react";
import { PageHero } from "@/components/site/Section";
import Picture from "@/components/site/Picture";
import { getLatestRelease } from "@/lib/release";

export const metadata: Metadata = {
  title: "Download",
  description: "Download DiceLogin for Windows.",
};

const requirements = [
  ["System", "Windows 10 or 11, 64-bit"],
  ["Browsers", "Google Chrome for DiceCore profiles, Mozilla Firefox for DiceFox profiles"],
  ["Memory", "4 GB RAM (8 GB or more for many open profiles)"],
  ["Disk", "500 MB for the app, plus space for your profiles"],
  ["Internet", "Needed to sign in and sync profiles"],
];

export const revalidate = 300;

export default async function DownloadPage() {
  const latest = await getLatestRelease();
  return (
    <>
      <PageHero eyebrow="Download" title="DiceLogin for Windows" text="Install the app, sign in with your DiceLogin account and create your first profile.">
        <div className="flex flex-col items-center gap-3">
          {latest.downloadUrl ? (
            <a href={latest.downloadUrl} className="btn-primary btn-lg">
              <svg viewBox="0 0 24 24" width={17} height={17} fill="currentColor" aria-hidden>
                <path d="M0 0h11.4v11.4H0zM12.6 0H24v11.4H12.6zM0 12.6h11.4V24H0zM12.6 12.6H24V24H12.6z" />
              </svg>{" "}
              Download for Windows
            </a>
          ) : (
            <span className="btn-secondary btn-lg pointer-events-none opacity-70">Download available soon</span>
          )}
          <span className="text-xs text-muted-foreground">Version {latest.version} · Windows 10 / 11 (64-bit)</span>
        </div>
      </PageHero>

      <section className="site-container pt-16">
        <Picture src="/images/download.jpg" alt="DiceLogin on a laptop and a desktop computer" width={1568} height={672} priority className="mx-auto max-w-5xl" />
      </section>

      <section className="site-container grid gap-5 py-16 md:grid-cols-3">
        {[
          { icon: Monitor, title: "1. Install", text: "Run the installer. If Windows SmartScreen asks, choose More info → Run anyway." },
          { icon: ShieldCheck, title: "2. Sign in", text: "Use your DiceLogin account. No account yet? Create one free." },
          { icon: RefreshCw, title: "3. Stay up to date", text: "DiceLogin updates itself in the background and tells you when a new version is ready." },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-xl border border-border bg-card p-6">
            <Icon size={20} className="text-primary" />
            <h2 className="mt-4 font-semibold text-foreground">{title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>

      <section className="site-container pb-20">
        <h2 className="text-xl font-semibold text-foreground">System requirements</h2>
        <dl className="mt-5 divide-y divide-border rounded-xl border border-border bg-card">
          {requirements.map(([k, v]) => (
            <div key={k} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:gap-6">
              <dt className="w-32 shrink-0 text-sm font-medium text-foreground">{k}</dt>
              <dd className="text-sm text-muted-foreground">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-muted-foreground">
          See what changed in each version in the{" "}
          <Link href="/changelog" className="font-medium text-primary hover:underline">
            changelog
          </Link>
          .
        </p>
      </section>
    </>
  );
}
