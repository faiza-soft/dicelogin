import ThemedImage from "@/components/site/ThemedImage";
import Link from "next/link";
import ThemeToggle from "@/components/theme/ThemeToggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background">
      <div aria-hidden className="bg-pips mask-fade pointer-events-none absolute inset-0" />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 size-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/[0.07] blur-3xl"
      />
      <header className="relative flex items-center justify-between px-6 py-5 sm:px-10">
        <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
          ← Back to site
        </Link>
        <ThemeToggle showLabels={false} className="border border-border bg-card/80 backdrop-blur" />
      </header>
      <main className="relative flex flex-1 items-center justify-center gap-12 px-4 py-8">
        <div className="hidden w-[360px] shrink-0 overflow-hidden rounded-2xl border border-border shadow-xl shadow-black/10 lg:block">
          <ThemedImage src="/images/auth-side.jpg" alt="" width={864} height={1216} sizes="360px" priority className="h-auto w-full" />
        </div>
        {children}
      </main>
      <footer className="relative flex justify-center gap-4 px-6 py-5 text-xs text-subtle-foreground">
        <span>© {new Date().getFullYear()} DiceLogin</span>
        <Link href="/terms" className="hover:text-foreground">Terms</Link>
        <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
      </footer>
    </div>
  );
}
