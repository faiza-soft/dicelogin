import Image, { type ImageProps } from "next/image";
import { cn } from "@/lib/utils";

/** Pictures in public/images that also have a "<name>-light.jpg" for the light theme */
const HAS_LIGHT = new Set([
  "about", "auth-side", "blog-organise", "blog-share", "changelog", "check", "download", "hero", "launch-offer",
  "legal", "not-found", "report-abuse", "support", "how-create", "how-install", "how-open",
  "feature-automation", "feature-extensions", "feature-organize", "feature-profiles", "feature-proxies", "feature-team",
  "usecase-ads", "usecase-affiliate", "usecase-agencies", "usecase-ecommerce", "usecase-social",
  "docs-api", "docs-automation", "docs-cloud-sync", "docs-extensions", "docs-getting-started", "docs-groups",
  "docs-import", "docs-local-api", "docs-profiles", "docs-proxies", "docs-security", "docs-team", "docs-troubleshooting",
]);

function lightVersion(src: string): string | null {
  const m = src.match(/^\/images\/([\w-]+)\.jpg$/);
  return m && HAS_LIGHT.has(m[1]) ? `/images/${m[1]}-light.jpg` : null;
}

/**
 * A picture that follows the site theme: `src` is the dark picture, and its
 * "-light" version, if listed above, is shown in the light theme.
 */
export default function ThemedImage({ src, alt, className, ...rest }: Omit<ImageProps, "src"> & { src: string }) {
  const light = lightVersion(src);
  if (!light) return <Image src={src} alt={alt} className={className} {...rest} />;
  return (
    <>
      <Image src={light} alt={alt} className={cn(className, "dark:hidden")} {...rest} />
      <Image src={src} alt={alt} className={cn(className, "hidden dark:block")} {...rest} />
    </>
  );
}
