"use client";

import { inputClass } from "@/features/dashboard/components/newProfile/fields";
import { cn } from "@/lib/utils";
import { MAX_SITES, POPULAR_SITES, parseSites, type RobotForm } from "./cookieSites";

/** Cookie Robot settings — in the Run dialog and in schedules */
export default function CookieRobotFields({ value, onChange }: { value: RobotForm; onChange: (next: RobotForm) => void }) {
  const { sites, bad } = parseSites(value.sites);
  const tooMany = sites.length > MAX_SITES;
  const number = (key: "minSeconds" | "maxSeconds", label: string) => (
    <input
      type="number"
      min={3}
      max={120}
      aria-label={label}
      className={cn(inputClass, "w-20")}
      value={value[key]}
      onChange={(e) => onChange({ ...value, [key]: Number(e.target.value) })}
    />
  );
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Visits each site, scrolls and reads for a while, so the profile gets cookies and history. It fills in nothing and presses no buttons. DiceCore profiles only.
      </p>
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label htmlFor="robot-sites" className="text-muted-foreground">
            Sites, one per line
          </label>
          <button
            type="button"
            className="text-xs font-medium text-primary hover:underline"
            onClick={() => onChange({ ...value, sites: [...sites, ...POPULAR_SITES.map((s) => `https://${s}`).filter((s) => !sites.includes(s))].join("\n") })}
          >
            Add popular sites
          </button>
        </div>
        <textarea
          id="robot-sites"
          className={`${inputClass} h-28 py-1.5 font-mono text-xs`}
          value={value.sites}
          onChange={(e) => onChange({ ...value, sites: e.target.value })}
          placeholder={"wikipedia.org\nbbc.com"}
        />
        <p className={`text-xs ${bad.length || tooMany ? "text-destructive" : "text-subtle-foreground"}`}>
          {bad.length
            ? `Not a web address: ${bad.slice(0, 3).join(", ")}`
            : tooMany
              ? `${sites.length} sites, but at most ${MAX_SITES} at a time`
              : `${sites.length} site${sites.length === 1 ? "" : "s"}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={cn(inputClass, "w-36")}
          aria-label="Pages on each site"
          value={value.pagesPerSite}
          onChange={(e) => onChange({ ...value, pagesPerSite: Number(e.target.value) })}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n} page{n === 1 ? "" : "s"} a site
            </option>
          ))}
        </select>
        {number("minSeconds", "Shortest time on a page")}
        <span>to</span>
        {number("maxSeconds", "Longest time on a page")}
        <span>seconds on each page</span>
      </div>
    </div>
  );
}
