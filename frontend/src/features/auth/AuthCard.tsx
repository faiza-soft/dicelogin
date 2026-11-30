import Link from "next/link";
import Logo from "@/components/brand/Logo";

/** Card used by every sign-in page */
export default function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="w-full max-w-[420px]">
      <div className="rounded-xl border border-border bg-card p-7 shadow-xl shadow-black/[0.04] sm:p-8">
        <Link href="/" aria-label="DiceLogin home" className="mb-7 inline-flex">
          <Logo height={30} priority />
        </Link>
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
        <div className="mt-6">{children}</div>
        {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
      </div>
    </div>
  );
}
