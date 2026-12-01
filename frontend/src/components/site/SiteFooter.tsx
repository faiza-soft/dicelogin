import Link from "next/link";
import Logo from "@/components/brand/Logo";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { CONTACT_EMAIL, FEATURES, USE_CASES } from "@/content/site";

const columns = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "Features" },
      { href: "/pricing", label: "Pricing" },
      { href: "/download", label: "Download" },
      { href: "/changelog", label: "Changelog" },
      ...FEATURES.slice(0, 3).map((f) => ({ href: `/features/${f.slug}`, label: f.title })),
    ],
  },
  {
    title: "Use cases",
    links: USE_CASES.map((u) => ({ href: `/use-cases/${u.slug}`, label: u.title })),
  },
  {
    title: "Resources",
    links: [
      { href: "/docs", label: "Documentation" },
      { href: "/docs/local-api", label: "Local API" },
      { href: "/check", label: "Fingerprint check" },
      { href: "/blog", label: "Blog" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/terms", label: "Terms of Service" },
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/acceptable-use", label: "Acceptable Use" },
      { href: "/refund-policy", label: "Refund Policy" },
      { href: "/cookies", label: "Cookie Policy" },
    ],
  },
];

export default function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="site-container grid gap-10 py-14 md:grid-cols-[1.2fr_repeat(4,1fr)]">
        <div className="space-y-4">
          <Logo height={28} />
          <p className="max-w-xs text-sm text-muted-foreground">
            Separate browser profiles for people and teams who manage many accounts.
          </p>
          <a href={`mailto:${CONTACT_EMAIL}`} className="block text-sm text-muted-foreground hover:text-foreground">
            {CONTACT_EMAIL}
          </a>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <p className="text-sm font-semibold text-foreground">{col.title}</p>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="site-container flex flex-col items-center justify-between gap-3 py-6 text-xs text-subtle-foreground sm:flex-row">
          <span>© {new Date().getFullYear()} DiceLogin. All rights reserved.</span>
          <ThemeToggle showLabels={false} />
        </div>
      </div>
    </footer>
  );
}
