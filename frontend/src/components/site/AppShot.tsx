import Image from "next/image";
import { cn } from "@/lib/utils";
import { ThemePreload } from "./ThemedImage";

/** A real screenshot of the desktop app — the dark one in dark mode, the light one in light mode */
export default function AppShot({ name, alt, priority, className }: { name: string; alt: string; priority?: boolean; className?: string }) {
  // both lazy: only the one that shows is fetched; at the top of a page, preloaded for the system theme
  const common = { width: 2880, height: 1800, sizes: "(min-width: 1024px) 1024px, 100vw", ...(priority ? { fetchPriority: "high" as const } : {}) };
  const light = `/images/app/app-${name}-light.jpg`;
  const dark = `/images/app/app-${name}-dark.jpg`;
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-black/10", className)}>
      {priority && <ThemePreload light={light} dark={dark} width={common.width} height={common.height} sizes={common.sizes} />}
      <Image src={light} alt={alt} {...common} className="h-auto w-full dark:hidden" />
      <Image src={dark} alt={alt} {...common} className="hidden h-auto w-full dark:block" />
    </div>
  );
}
