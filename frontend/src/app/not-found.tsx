import ThemedImage from "@/components/site/ThemedImage";
import Link from "next/link";
import Logo from "@/components/brand/Logo";

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 text-center">
      <div aria-hidden className="bg-pips mask-fade pointer-events-none absolute inset-0" />
      <Link href="/" className="relative">
        <Logo height={30} />
      </Link>
      <ThemedImage src="/images/not-found.jpg" alt="" width={1264} height={848} sizes="420px" className="relative mt-10 w-full max-w-[420px] rounded-2xl border border-border" />
      <p className="relative mt-8 text-sm font-semibold text-primary">404</p>
      <h1 className="relative mt-2 text-3xl font-semibold text-foreground">Page not found</h1>
      <p className="relative mt-3 max-w-md text-muted-foreground">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <div className="relative mt-8 flex gap-3">
        <Link href="/" className="btn-primary">
          Go home
        </Link>
        <Link href="/docs" className="btn-secondary">
          Documentation
        </Link>
      </div>
    </div>
  );
}
