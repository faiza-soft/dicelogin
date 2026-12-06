import Image from "next/image";
import { cn } from "@/lib/utils";
import diceCoreLogo from "../../../public/assets/image/dicecore.png";
import diceFoxLogo from "../../../public/assets/image/dicefox.png";

/** DiceCore (Chromium engine) / DiceFox (Firefox engine) logo, so a profile's browser is clear at a glance */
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
      src={fox ? diceFoxLogo : diceCoreLogo}
      alt={fox ? "DiceFox" : "DiceCore"}
      width={size}
      height={size}
      className={cn("shrink-0 select-none", className)}
    />
  );
}
