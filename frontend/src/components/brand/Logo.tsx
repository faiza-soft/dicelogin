import Image from "next/image";
import { cn } from "@/lib/utils";
import mark from "../../../public/brand/dicelogin-mark.png";
import logoLight from "../../../public/brand/dicelogin-logo-light.png";
import logoDark from "../../../public/brand/dicelogin-logo-dark.png";

type LogoProps = {
  /** "full" = icon + DiceLogin wordmark, "mark" = শুধু dice icon */
  variant?: "full" | "mark";
  /** px height */
  height?: number;
  className?: string;
  priority?: boolean;
};

/**
 * Theme-aware logo. দুটো image render হয়, CSS (`dark:`) দিয়ে একটা দেখায় —
 * তাই hydration mismatch বা flash হয় না।
 */
export default function Logo({ variant = "full", height = 32, className, priority }: LogoProps) {
  if (variant === "mark") {
    const width = Math.round((height * mark.width) / mark.height);
    return (
      <Image
        src={mark}
        alt="DiceLogin"
        width={width}
        height={height}
        preload={priority}
        className={cn("shrink-0 select-none", className)}
      />
    );
  }

  const width = Math.round((height * logoLight.width) / logoLight.height);
  const top = priority ? ({ fetchPriority: "high" } as const) : {};
  return (
    <span className={cn("inline-flex shrink-0 select-none", className)}>
      {/* lazy, so only the logo that shows is fetched (a preload or "eager" would fetch both) */}
      <Image src={logoLight} alt="DiceLogin" width={width} height={height} {...top} className="dark:hidden" />
      <Image src={logoDark} alt="DiceLogin" width={width} height={height} {...top} className="hidden dark:block" />
    </span>
  );
}
