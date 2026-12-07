"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Cloud,
  Fingerprint,
  History,
  LifeBuoy,
  Menu,
  Newspaper,
  Terminal,
  X,
  type LucideIcon,
} from "lucide-react";
import Logo from "@/components/brand/Logo";
import SiteIcon from "@/components/site/SiteIcon";
import { FEATURES, USE_CASES, type IconName } from "@/content/site";
import { useAuth } from "@/provider/authProvider";
import { homeFor } from "@/lib/site";
import { cn } from "@/lib/utils";

type Item = { href: string; title: string; text: string; icon: IconName | LucideIcon };


const MENUS: { id: string; label: string; items: Item[]; side: "product" | "usecases" | "resources" }[] = [
  {
    id: "product",
    label: "Product",
    side: "product",
    items: FEATURES.map((f) => ({ href: `/features/${f.slug}`, title: f.title, text: f.summary, icon: f.icon })),
  },
  {
    id: "usecases",
    label: "Use cases",
    side: "usecases",
    items: USE_CASES.map((u) => ({ href: `/use-cases/${u.slug}`, title: u.title, text: u.summary, icon: u.icon })),
  },
  {
    id: "resources",
    label: "Resources",
    side: "resources",
    items: [
      { href: "/docs", title: "Documentation", text: "Set up profiles, proxies and your team, step by step.", icon: BookOpen },
      { href: "/docs/local-api", title: "Local API", text: "Drive profiles with Puppeteer, Playwright or Selenium.", icon: Terminal },
      { href: "/docs/api", title: "Cloud API and webhooks", text: "Create and open profiles from your own servers.", icon: Cloud },
      { href: "/check", title: "Browser check", text: "See what sites can tell about a browser — free.", icon: Fingerprint },
      { href: "/blog", title: "Blog", text: "Guides for running many accounts safely.", icon: Newspaper },
      { href: "/changelog", title: "Changelog", text: "What is new in every DiceLogin release.", icon: History },
      { href: "/contact", title: "Contact and support", text: "Questions, sales or help with your account.", icon: LifeBuoy },
    ],
  },
];

const LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/download", label: "Download" },
];

function ItemIcon({ icon }: { icon: Item["icon"] }) {
  if (typeof icon === "string") return <SiteIcon name={icon} size={18} />;
  const Icon = icon;
  return <Icon size={18} strokeWidth={1.75} />;
}

function MenuItem({ item, onPick }: { item: Item; onPick: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onPick}
      className="group flex gap-3 rounded-lg p-3 transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
        <ItemIcon icon={item.icon} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{item.title}</span>
        <span className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.text}</span>
      </span>
    </Link>
  );
}

/** The right-hand card of each panel */
function SideCard({ side, onPick }: { side: "product" | "usecases" | "resources"; onPick: () => void }) {
  if (side === "product")
    return (
      <Link
        href="/features"
        onClick={onPick}
        className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-muted/40 transition-colors hover:border-primary/40"
      >
        <div className="relative aspect-[16/10] overflow-hidden border-b border-border">
          <Image src="/images/app/app-profiles-light.jpg" alt="" fill sizes="320px" className="object-cover object-left-top dark:hidden" />
          <Image src="/images/app/app-profiles-dark.jpg" alt="" fill sizes="320px" className="hidden object-cover object-left-top dark:block" />
        </div>
        <div className="p-4">
          <p className="text-sm font-semibold text-foreground">Every feature in every plan</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">Profiles, proxies, team, automation and extensions — nothing locked.</p>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary">
            All features <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </Link>
    );
  if (side === "usecases")
    return (
      <div className="flex h-full flex-col justify-between rounded-xl border border-border bg-muted/40 p-5">
        <div>
          <p className="text-sm font-semibold text-foreground">Your work isn&apos;t listed?</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            If you sign in to many accounts, DiceLogin keeps each one in its own clean browser.
          </p>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <Link href="/docs/getting-started" onClick={onPick} className="btn-secondary w-full">
            Getting started
          </Link>
          <Link href="/signup" onClick={onPick} className="btn-primary w-full">
            Try it free
          </Link>
        </div>
      </div>
    );
  return (
    <Link
      href="/docs/api"
      onClick={onPick}
      className="group flex h-full flex-col justify-between rounded-xl border border-border bg-muted/40 p-5 transition-colors hover:border-primary/40"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">For developers</p>
        <p className="mt-2 text-sm font-semibold text-foreground">Create 500 profiles with one request</p>
        {/* coloured by hand like the docs (GitHub light / dark colours) — too small to send a highlighter for */}
        <pre className="mt-3 overflow-hidden rounded-lg border border-border bg-[var(--code-bg)] p-3 font-mono text-[11px] leading-5 text-foreground">
          <span className="font-semibold text-[#cf222e] dark:text-[#ff7b72]">POST</span>{" "}
          <span className="text-[#0a3069] dark:text-[#a5d6ff]">/api/v1/profiles/bulk-create</span>
          {"\n{ "}
          <span className="text-[#0550ae] dark:text-[#79c0ff]">&quot;count&quot;</span>:{" "}
          <span className="text-[#0550ae] dark:text-[#79c0ff]">500</span>,{"\n  "}
          <span className="text-[#0550ae] dark:text-[#79c0ff]">&quot;namePattern&quot;</span>:{" "}
          <span className="text-[#0a3069] dark:text-[#a5d6ff]">&quot;Shop {"{n}"}&quot;</span>
          {" }"}
        </pre>
      </div>
      <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary">
        Read the API docs <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

export default function SiteHeader() {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobileSection, setMobileSection] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const headerRef = useRef<HTMLElement>(null);

  // close everything when the page changes (also on back / forward)
  const [shownPath, setShownPath] = useState(pathname);
  if (pathname !== shownPath) {
    setShownPath(pathname);
    setOpenMenu(null);
    setMobileOpen(false);
  }

  // Escape and clicks outside close the panel
  useEffect(() => {
    if (!openMenu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenMenu(null);
    const onClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setOpenMenu(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [openMenu]);

  const show = (id: string) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpenMenu(id);
  };
  const hideSoon = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpenMenu(null), 150);
  };
  const close = () => {
    setOpenMenu(null);
    setMobileOpen(false);
  };

  const actions = loading ? (
    <span className="h-9 w-32" />
  ) : user ? (
    <Link href={homeFor(user.role)} className="btn-primary">
      Open account
    </Link>
  ) : (
    <>
      <Link href="/login" className="btn-ghost">
        Log in
      </Link>
      <Link href="/signup" className="btn-primary">
        Get started
      </Link>
    </>
  );

  const active = MENUS.find((m) => m.id === openMenu);
  const sectionActive = (id: string) =>
    (id === "product" && pathname.startsWith("/features")) ||
    (id === "usecases" && pathname.startsWith("/use-cases")) ||
    (id === "resources" && ["/docs", "/blog", "/changelog", "/check", "/contact"].some((p) => pathname.startsWith(p)));

  return (
    <header ref={headerRef} className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
      <div className="site-container flex h-16 items-center gap-8">
        <Link href="/" aria-label="DiceLogin home" className="shrink-0">
          <Logo height={28} priority />
        </Link>

        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex" onMouseLeave={hideSoon}>
          {MENUS.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-expanded={openMenu === m.id}
              aria-controls={`menu-${m.id}`}
              onMouseEnter={() => show(m.id)}
              onClick={() => setOpenMenu((v) => (v === m.id ? null : m.id))}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                openMenu === m.id || sectionActive(m.id) ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m.label}
              <ChevronDown size={14} className={cn("transition-transform", openMenu === m.id && "rotate-180")} />
            </button>
          ))}
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onMouseEnter={() => setOpenMenu(null)}
              className={cn(
                "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                pathname.startsWith(l.href) ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-2 lg:flex">{actions}</div>
        <button
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
          className="ml-auto inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent lg:hidden"
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {/* Desktop mega panel */}
      {active && (
        <div
          id={`menu-${active.id}`}
          onMouseEnter={() => show(active.id)}
          onMouseLeave={hideSoon}
          className="absolute inset-x-0 top-full hidden border-b border-border bg-background shadow-xl shadow-black/10 lg:block"
        >
          <div className="site-container grid gap-6 py-6 lg:grid-cols-[1fr_300px]">
            <div className="grid content-start gap-1 sm:grid-cols-2">
              {active.items.map((item) => (
                <MenuItem key={item.href} item={item} onPick={close} />
              ))}
              {active.id !== "resources" && (
                <Link
                  href={active.id === "product" ? "/features" : "/use-cases"}
                  onClick={close}
                  className="flex items-center gap-1 rounded-lg p-3 text-sm font-medium text-primary hover:bg-accent"
                >
                  {active.id === "product" ? "All features" : "All use cases"} <ArrowRight size={14} />
                </Link>
              )}
            </div>
            <div className="hidden lg:block">
              <SideCard side={active.side} onPick={close} />
            </div>
          </div>
        </div>
      )}

      {/* Mobile: sections open in place */}
      {mobileOpen && (
        <div className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-border bg-background lg:hidden">
          <nav aria-label="Main" className="site-container flex flex-col gap-1 py-3">
            {MENUS.map((m) => (
              <div key={m.id}>
                <button
                  type="button"
                  aria-expanded={mobileSection === m.id}
                  onClick={() => setMobileSection((v) => (v === m.id ? null : m.id))}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium text-foreground hover:bg-accent"
                >
                  {m.label}
                  <ChevronDown size={16} className={cn("transition-transform", mobileSection === m.id && "rotate-180")} />
                </button>
                {mobileSection === m.id && (
                  <div className="pb-2 pl-1">
                    {m.items.map((item) => (
                      <MenuItem key={item.href} item={item} onPick={close} />
                    ))}
                  </div>
                )}
              </div>
            ))}
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={close}
                className="rounded-md px-3 py-2.5 text-sm font-medium text-foreground hover:bg-accent"
              >
                {l.label}
              </Link>
            ))}
            <div className="mt-2 flex gap-2 border-t border-border pt-3">{actions}</div>
          </nav>
        </div>
      )}
    </header>
  );
}
