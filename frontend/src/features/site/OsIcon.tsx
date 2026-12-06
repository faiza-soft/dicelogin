import type { Os } from "@/lib/platforms";
import { cn } from "@/lib/utils";

const FILE: Record<Os, string> = { windows: "windows", mac: "apple", linux: "linux" };

/** The system's logo in the text colour */
export default function OsIcon({ os, size = 16, className }: { os: Os; size?: number; className?: string }) {
  const url = `url(/icons/os/${FILE[os]}.svg)`;
  return (
    <span
      aria-hidden
      className={cn("inline-block shrink-0 bg-current", className)}
      style={{ width: size, height: size, maskImage: url, WebkitMaskImage: url, maskSize: "contain", WebkitMaskSize: "contain", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskPosition: "center", WebkitMaskPosition: "center" }}
    />
  );
}
