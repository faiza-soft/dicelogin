import Image from "next/image";
import { cn } from "@/lib/utils";
import chromiumLogo from "../../../public/assets/image/chromium-128.png";
import firefoxLogo from "../../../public/assets/image/firefox-128.png";

/**
 * Profile কোন engine-এ চলে তা বোঝাতে আসল Chromium / Firefox logo।
 * Logo অপরিবর্তিত রাখতে হবে (রং/আকার বদলানো নিষেধ — Google ও Mozilla-র brand guideline)।
 */
export default function EngineIcon({
  engine,
  size = 20,
  className,
}: {
  engine: string;
  size?: number;
  className?: string;
}) {
  const fox = engine === "firefox";
  return (
    <Image
      src={fox ? firefoxLogo : chromiumLogo}
      alt={fox ? "Firefox engine" : "Chromium engine"}
      width={size}
      height={size}
      className={cn("shrink-0 select-none", className)}
    />
  );
}
