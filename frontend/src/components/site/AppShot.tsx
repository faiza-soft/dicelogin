import Image from "next/image";
import { cn } from "@/lib/utils";

/** A real screenshot of the desktop app — the dark one in dark mode, the light one in light mode */
export default function AppShot({ name, alt, priority, className }: { name: string; alt: string; priority?: boolean; className?: string }) {
  const common = { width: 2880, height: 1800, priority, sizes: "(min-width: 1024px) 1024px, 100vw" } as const;
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-black/10", className)}>
      <Image src={`/images/app/app-${name}-light.jpg`} alt={alt} {...common} className="h-auto w-full dark:hidden" />
      <Image src={`/images/app/app-${name}-dark.jpg`} alt={alt} {...common} className="hidden h-auto w-full dark:block" />
    </div>
  );
}
