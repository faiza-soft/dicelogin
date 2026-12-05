import ThemedImage from "@/components/site/ThemedImage";
import { cn } from "@/lib/utils";

/** A framed illustration; a <name>-light picture next to it is shown in the light theme */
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
    <div className={cn("overflow-hidden rounded-2xl border border-border bg-card shadow-lg shadow-black/10", className)}>
      <ThemedImage src={src} alt={alt} width={width} height={height} priority={priority} sizes="(min-width: 1024px) 960px, 100vw" className="h-auto w-full" />
    </div>
  );
}
