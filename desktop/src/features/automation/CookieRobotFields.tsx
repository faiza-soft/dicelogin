"use client";

import { inputClass } from "@/features/dashboard/components/newProfile/fields";
import { cn } from "@/lib/utils";
import { MAX_SITES, POPULAR_SITES, parseSites, type RobotForm } from "./cookieSites";
import { tr, trn } from "@/i18n/t";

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
        {tr("Visits each site, scrolls and reads for a while, so the profile gets cookies and history. It fills in nothing and presses no buttons. DiceCore profiles only.")}
      </p>
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label htmlFor="robot-sites" className="text-muted-foreground">
            {tr("Sites, one per line")}
          </label>
          <button
            type="button"
            className="text-xs font-medium text-primary hover:underline"
            onClick={() => onChange({ ...value, sites: [...sites, ...POPULAR_SITES.map((s) => `https://${s}`).filter((s) => !sites.includes(s))].join("\n") })}
          >
            {tr("Add popular sites")}
          </button>
        </div>
        <textarea
          id="robot-sites"
          className={`${inputClass} h-28 py-1.5 font-mono text-xs`}
          value={value.sites}
          onChange={(e) => onChange({ ...value, sites: e.target.value })}
          placeholder={tr("wikipedia.org\nbbc.com")}
        />
        <p className={`text-xs ${bad.length || tooMany ? "text-destructive" : "text-subtle-foreground"}`}>
          {bad.length
            ? tr("Not a web address: {value}", { value: bad.slice(0, 3).join(", ") })
            : tooMany
              ? tr("{count} sites, but at most {MAX_SITES} at a time", { count: sites.length, MAX_SITES })
              : trn(sites.length, "{n} site", "{n} sites")}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={cn(inputClass, "w-36")}
          aria-label={tr("Pages on each site")}
          value={value.pagesPerSite}
          onChange={(e) => onChange({ ...value, pagesPerSite: Number(e.target.value) })}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {trn(n, "{n} page a site", "{n} pages a site")}
            </option>
          ))}
        </select>
        {number("minSeconds", tr("Shortest time on a page"))}
        <span>{tr("to")}</span>
        {number("maxSeconds", tr("Longest time on a page"))}
        <span>{tr("seconds on each page")}</span>
      </div>
    </div>
  );
}
