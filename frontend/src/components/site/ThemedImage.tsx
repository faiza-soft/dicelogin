import Image, { getImageProps, type ImageProps } from "next/image";
import { cn } from "@/lib/utils";

/** Pictures in public/images that also have a "<name>-light.jpg" for the light theme */
const HAS_LIGHT = new Set([
  "about", "sign-in", "blog-organise", "blog-share", "changelog", "check", "download", "hero", "launch-offer",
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
 * The two pictures of a theme pair are lazy, so the browser fetches only the one that shows; for a picture
 * at the top of the page (`priority`) each also gets a preload limited to the matching system theme
 * (the site's default), so a visitor still fetches one picture, early. Someone who picked the other theme
 * by hand gets theirs a moment later.
 */
export function ThemePreload({ light, dark, ...img }: Omit<ImageProps, "src" | "alt" | "priority" | "preload" | "loading"> & { light: ImageProps["src"]; dark: ImageProps["src"] }) {
  const one = (src: ImageProps["src"], scheme: string) => {
    const { props } = getImageProps({ ...img, src, alt: "" });
    return (
      <link
        rel="preload"
        as="image"
        href={props.srcSet ? undefined : props.src}
        imageSrcSet={props.srcSet}
        imageSizes={props.sizes}
        media={`(prefers-color-scheme: ${scheme})`}
        fetchPriority="high"
      />
    );
  };
  return (
    <>
      {one(light, "light")}
      {one(dark, "dark")}
    </>
  );
}

/**
 * A picture that follows the site theme: `src` is the dark picture, and its
 * "-light" version, if listed above, is shown in the light theme.
 */
export default function ThemedImage({ src, alt, className, priority, ...rest }: Omit<ImageProps, "src"> & { src: string }) {
  // an uploaded picture (Admin → Content) lives on the API, not in public/
  if (/^https?:\/\//i.test(src)) {
    const { width, height } = rest;
    // eslint-disable-next-line @next/next/no-img-element -- remote picture, no image optimisation for it
    return <img src={src} alt={alt} width={Number(width) || undefined} height={Number(height) || undefined} loading={priority ? "eager" : "lazy"} className={className} />;
  }
  const light = lightVersion(src);
  if (!light) return <Image src={src} alt={alt} className={className} preload={priority} {...rest} />;
  // both lazy: only the one that shows is fetched (see ThemePreload)
  const top = priority ? ({ fetchPriority: "high" } as const) : {};
  return (
    <>
      {priority && <ThemePreload light={light} dark={src} {...rest} />}
      <Image src={light} alt={alt} className={cn(className, "dark:hidden")} {...top} {...rest} />
      <Image src={src} alt={alt} className={cn(className, "hidden dark:block")} {...top} {...rest} />
    </>
  );
}
