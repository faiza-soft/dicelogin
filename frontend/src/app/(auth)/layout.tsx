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
      <aside className="sticky top-0 hidden h-screen p-3 lg:block">
        {/* same colour as the picture background, so the picture has no visible edge */}
        <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-[#ebecee] dark:bg-[#0e0f11]">
          <Link href="/" aria-label="DiceLogin home" className="m-8 mb-0 inline-flex self-start xl:m-10 xl:mb-0">
            <Logo height={30} priority />
          </Link>
          {/* the whole picture, between the logo and the text — never under the text */}
          <div className="flex min-h-0 flex-1 items-center justify-center px-8">
            {/* a box with the picture's own shape, so the soft edge follows the picture */}
            <div className="relative aspect-[928/1152] h-full max-h-[620px]">
              <ThemedImage
                src="/images/sign-in.jpg"
                alt=""
                fill
                sizes="(min-width: 1024px) 500px, 0px"
                priority
                className="object-cover [mask-image:radial-gradient(closest-side,black_60%,transparent)]"
              />
            </div>
          </div>
          <div className="p-8 pt-0 xl:p-10 xl:pt-0">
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
          <Link href="/" className="text-sm text-muted-foreground hover:text-foreground tap">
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
