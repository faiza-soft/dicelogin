import Image from "next/image";
import { cn } from "@/lib/utils";

/** A framed illustration (the generated pictures are 3:2 or wider, dark) */
export default function Picture({
  src,
  alt,
  width = 1264,
  height = 848,
  priority,
  className,
}: {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-border bg-[#0b0b0e] shadow-lg shadow-black/10", className)}>
      <Image src={src} alt={alt} width={width} height={height} priority={priority} sizes="(min-width: 1024px) 960px, 100vw" className="h-auto w-full" />
    </div>
  );
}
