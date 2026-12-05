import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** খালি অবস্থা — DiceLogin pip background সহ */
export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("relative flex flex-col items-center justify-center overflow-hidden px-6 py-16 text-center", className)}>
      <div aria-hidden className="bg-pips mask-fade pointer-events-none absolute inset-0 opacity-70" />
      <span className="relative flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <Icon size={22} strokeWidth={1.75} />
      </span>
      <h3 className="relative mt-4 text-base font-semibold text-foreground">{title}</h3>
      {description && <p className="relative mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="relative mt-5">{action}</div>}
    </div>
  );
}
