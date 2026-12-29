"use client";

import { useId, useRef, useState } from "react";
import { Link2 } from "lucide-react";
import type { IconType } from "react-icons";
import { FaAmazon, FaLinkedin, FaMicrosoft } from "react-icons/fa6";
import {
  SiDiscord,
  SiEbay,
  SiEtsy,
  SiFacebook,
  SiGithub,
  SiGmail,
  SiGoogle,
  SiInstagram,
  SiPaypal,
  SiPinterest,
  SiReddit,
  SiShopify,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";
import { cn } from "@/lib/utils";
import { inputClass } from "./fields";

// The account's website: type any domain, or pick a popular one from the list under the field.
// The app's own list (not the browser's <datalist>), so it looks like the rest of the app.

// each site with its logo (bundled with the app — nothing is fetched from the sites) and its colour
const SITES: Record<string, { Icon: IconType; bg: string }> = {
  "amazon.com": { Icon: FaAmazon, bg: "#ff9900" },
  "discord.com": { Icon: SiDiscord, bg: "#5865f2" },
  "ebay.com": { Icon: SiEbay, bg: "#e53238" },
  "etsy.com": { Icon: SiEtsy, bg: "#f1641e" },
  "facebook.com": { Icon: SiFacebook, bg: "#1877f2" },
  "github.com": { Icon: SiGithub, bg: "#181717" },
  "gmail.com": { Icon: SiGmail, bg: "#ea4335" },
  "google.com": { Icon: SiGoogle, bg: "#4285f4" },
  "instagram.com": { Icon: SiInstagram, bg: "#e1306c" },
  "linkedin.com": { Icon: FaLinkedin, bg: "#0a66c2" },
  "outlook.com": { Icon: FaMicrosoft, bg: "#0078d4" },
  "paypal.com": { Icon: SiPaypal, bg: "#003087" },
  "pinterest.com": { Icon: SiPinterest, bg: "#e60023" },
  "reddit.com": { Icon: SiReddit, bg: "#ff4500" },
  "shopify.com": { Icon: SiShopify, bg: "#5e8e3e" },
  "tiktok.com": { Icon: SiTiktok, bg: "#010101" },
  "x.com": { Icon: SiX, bg: "#000000" },
  "youtube.com": { Icon: SiYoutube, bg: "#ff0000" },
};

export const SITE_SUGGESTIONS = Object.keys(SITES);

/** The suggestions that fit what's typed: all of them when empty, none once it's exactly one of them */
export const matchSites = (typed: string) => {
  const q = typed.trim().toLowerCase();
  if (SITE_SUGGESTIONS.includes(q)) return [];
  return q ? SITE_SUGGESTIONS.filter((s) => s.includes(q)) : SITE_SUGGESTIONS;
};

/** The site's logo on its colour; a plain link icon for any other site */
export function SiteMark({ site }: { site: string }) {
  const known = SITES[site.trim().toLowerCase()];
  const Icon = known?.Icon ?? Link2;
  return (
    <span
      aria-hidden
      className="flex size-5 shrink-0 items-center justify-center rounded-[5px] text-white ring-1 ring-inset ring-white/10"
      style={{ background: known?.bg ?? "#3f3f46" }}
    >
      <Icon size={11} />
    </span>
  );
}

export default function SiteInput({
  value,
  onChange,
  placeholder,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  "aria-label"?: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listRef = useRef<HTMLUListElement>(null);
  const items = open ? matchSites(value) : [];
  const shown = items.length > 0;

  const pick = (s: string) => {
    onChange(s);
    setOpen(false);
    setActive(-1);
  };

  const move = (to: number) => {
    setActive(to);
    listRef.current?.children[to]?.scrollIntoView?.({ block: "nearest" });
  };

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2">
        <SiteMark site={value} />
      </span>
      <input
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        className={cn(inputClass, "pl-9")}
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setActive(-1);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!open) return setOpen(true);
            if (shown) move(Math.min(active + 1, items.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (shown) move(Math.max(active - 1, 0));
          } else if (e.key === "Enter" && shown && active >= 0) {
            e.preventDefault();
            pick(items[active]);
          } else if (e.key === "Escape" && shown) {
            e.preventDefault();
            setOpen(false);
            setActive(-1);
          }
        }}
      />
      {shown && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className="absolute inset-x-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          {items.map((s, i) => (
            <li
              key={s}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // keep the focus in the field, so picking doesn't close the list first
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(s)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 text-sm",
                i === active && "bg-accent text-accent-foreground",
              )}
            >
              <SiteMark site={s} />
              {s}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
