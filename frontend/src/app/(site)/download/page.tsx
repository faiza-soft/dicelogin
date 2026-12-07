import type { Metadata } from "next";
import Link from "next/link";
import { Download, Monitor, RefreshCw, ShieldCheck } from "lucide-react";
import { PageHero } from "@/components/site/Section";
import Picture from "@/components/site/Picture";
import { getLatestRelease } from "@/lib/release";
import { SYSTEMS } from "@/lib/platforms";
import DownloadChooser from "@/features/site/DownloadChooser";
import OsIcon from "@/features/site/OsIcon";

export const metadata: Metadata = {
  title: "Download for Windows, macOS and Linux",
  description:
    "Download DiceLogin, the antidetect browser for Windows, macOS (Apple silicon and Intel) and Linux. No other browser to install.",
};

const requirements = [
  ...SYSTEMS.map((s) => [s.name, s.requirement]),
  ["Browsers", "None to install — DiceLogin downloads its own DiceCore and DiceFox engines and keeps them up to date"],
  ["Internet", "Needed the first time a browser engine is downloaded (about 150–250 MB each)"],
  ["Memory", "4 GB RAM (8 GB or more for many open profiles)"],
  ["Disk", "500 MB for the app, plus space for your profiles"],
  ["Internet", "Needed to sign in and sync profiles"],
];

export const revalidate = 300;

export default async function DownloadPage() {
  const latest = await getLatestRelease();
  return (
    <>
      <PageHero eyebrow="Download" title="DiceLogin for Windows, macOS and Linux" text="Install the app, sign in with your DiceLogin account and create your first profile.">
        <DownloadChooser downloads={latest.downloads} version={latest.version} />
      </PageHero>

      <section className="site-container pt-16">
        <Picture src="/images/download.jpg" alt="DiceLogin on a laptop and a desktop computer" width={1568} height={672} priority className="mx-auto max-w-5xl" />
      </section>

      <section className="site-container grid gap-5 py-16 md:grid-cols-3">
        {[
          { icon: Monitor, title: "1. Install", text: "Run the installer for your system — the steps for each are below." },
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

      <section className="site-container pb-16">
        <h2 className="text-xl font-semibold text-foreground">All downloads</h2>
        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          {SYSTEMS.map((sys) => (
            <div key={sys.os} id={sys.os} className="flex scroll-mt-24 flex-col rounded-xl border border-border bg-card p-6">
              <h3 className="flex items-center gap-2 font-semibold text-foreground">
                <OsIcon os={sys.os} size={18} /> {sys.name}
              </h3>
              <ul className="mt-4 space-y-2">
                {sys.files.map((f) => (
                  <li key={f.key} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{f.label}</p>
                      <p className="text-xs text-muted-foreground">{f.hint}</p>
                    </div>
                    {latest.downloads[f.key] ? (
                      <a href={latest.downloads[f.key]} className="btn-secondary shrink-0" aria-label={`Download ${sys.name} — ${f.label}`}>
                        <Download size={14} /> Download
                      </a>
                    ) : (
                      <span className="shrink-0 text-xs text-muted-foreground">Coming soon</span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-muted-foreground">{sys.install}</p>
            </div>
          ))}
        </div>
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
