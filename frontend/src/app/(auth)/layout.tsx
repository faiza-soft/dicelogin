import { Check } from "lucide-react";
import Link from "next/link";
import Logo from "@/components/brand/Logo";
import ThemedImage from "@/components/site/ThemedImage";
import ThemeToggle from "@/components/theme/ThemeToggle";

const points = [
  "Every profile has its own cookies, fingerprint and proxy",
  "Share profiles with your team, not passwords",
  "Create and open profiles from your own code",
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Left: picture and what DiceLogin is (large screens only) */}
      <aside className="relative hidden p-3 lg:block">
        <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card">
          <ThemedImage src="/images/sign-in.jpg" alt="" fill sizes="50vw" priority className="object-cover" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent" />
          <Link href="/" aria-label="DiceLogin home" className="relative m-8 inline-flex self-start">
            <Logo height={30} priority />
          </Link>
          <div className="relative mt-auto p-8 xl:p-10">
            <h2 className="max-w-md text-2xl font-semibold leading-tight text-foreground xl:text-3xl">
              Many accounts. One clean browser for each.
            </h2>
            <ul className="mt-5 space-y-2.5">
              {points.map((p) => (
                <li key={p} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                  <Check size={16} className="mt-0.5 shrink-0 text-primary" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>

      {/* Right: the form */}
      <div className="relative flex min-h-screen flex-col">
        <div aria-hidden className="bg-pips mask-fade pointer-events-none absolute inset-0 lg:hidden" />
        <header className="relative flex items-center justify-between px-6 py-5 sm:px-10">
          <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
            ← Back to site
          </Link>
          <ThemeToggle showLabels={false} className="border border-border bg-card/80 backdrop-blur" />
        </header>
        <main className="relative flex flex-1 items-center justify-center px-4 py-8">{children}</main>
        <footer className="relative flex justify-center gap-4 px-6 py-5 text-xs text-subtle-foreground">
          <span>© {new Date().getFullYear()} DiceLogin</span>
          <Link href="/terms" className="hover:text-foreground">Terms</Link>
          <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
        </footer>
      </div>
    </div>
  );
}
