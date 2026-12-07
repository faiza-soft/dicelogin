"use client";

import { useSyncExternalStore } from "react";
import { Download, Smartphone } from "lucide-react";
import { SYSTEMS, detectOs, type Downloads, type Os } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import OsIcon from "./OsIcon";

const noop = () => () => {};

/**
 * The download button for the visitor's system (Windows until the browser says otherwise),
 * then every system's installers. variant="list" (account panel) shows one row per installer.
 */
export default function DownloadChooser({ downloads, version, variant = "hero" }: { downloads: Downloads; version: string; variant?: "hero" | "list" }) {
  // null on the server and in the first render, then this browser's system
  const os = useSyncExternalStore<Os | "phone" | null>(noop, detectOs, () => null);
  const any = SYSTEMS.some((s) => s.files.some((f) => downloads[f.key]));

  if (variant === "list") {
    return (
      <ul className="divide-y divide-border">
        {SYSTEMS.flatMap((s) =>
          s.files.map((f) => (
            <li key={f.key} className={cn("flex flex-wrap items-center gap-4 py-3.5 first:pt-0 last:pb-0", os === s.os && "font-medium")}>
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <OsIcon os={s.os} size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-foreground">
                  {s.name} — {f.label}
                  {os === s.os && <span className="ml-2 rounded-full bg-primary-soft px-2 py-0.5 text-xs text-primary">This computer</span>}
                </p>
                <p className="text-sm font-normal text-muted-foreground">
                  Version {version} · {f.hint}
                </p>
              </div>
              {downloads[f.key] ? (
                <a href={downloads[f.key]} className={os === s.os ? "btn-primary" : "btn-secondary"}>
                  <Download size={15} /> Download
                </a>
              ) : (
                <span className="text-sm font-normal text-muted-foreground">Coming soon</span>
              )}
            </li>
          )),
        )}
      </ul>
    );
  }

  // a phone can't run the desktop app (Android is not desktop Linux): say so and list every system
  if (os === "phone") {
    return (
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground">
          <Smartphone size={16} className="text-primary" /> DiceLogin is a desktop app
        </span>
        <p className="text-sm text-muted-foreground">
          It runs on Windows, macOS and Linux computers — there&apos;s no phone app. Open this page on your computer, or pick a download below.
        </p>
        {any && (
          <div className="flex flex-wrap justify-center gap-2">
            {SYSTEMS.map((s) => (
              <a key={s.os} href={`#${s.os}`} className="btn-secondary">
                <OsIcon os={s.os} size={14} /> {s.name}
              </a>
            ))}
          </div>
        )}
        <span className="text-xs text-muted-foreground">Version {version}</span>
      </div>
    );
  }

  const mine = SYSTEMS.find((s) => s.os === (os ?? "windows"))!;
  const main = mine.files.find((f) => downloads[f.key]);
  return (
    <div className="flex flex-col items-center gap-3">
      {!any ? (
        <span className="btn-secondary btn-lg pointer-events-none opacity-70">Download available soon</span>
      ) : main ? (
        <>
          <a href={downloads[main.key]} className="btn-primary btn-lg">
            <OsIcon os={mine.os} size={17} /> Download for {mine.name}
            {mine.files.length > 1 && <span className="font-normal opacity-80">· {main.label.replace(/^Mac with /, "")}</span>}
          </a>
          {mine.files
            .filter((f) => f !== main && downloads[f.key])
            .map((f) => (
              <a key={f.key} href={downloads[f.key]} className="text-sm font-medium text-primary hover:underline tap">
                {f.label} ({f.hint})
              </a>
            ))}
        </>
      ) : (
        <span className="btn-secondary btn-lg pointer-events-none opacity-70">{mine.name} version coming soon</span>
      )}
      <span className="text-xs text-muted-foreground">
        Version {version} · {mine.requirement}
      </span>
      {any && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <span>Other systems:</span>
          {SYSTEMS.filter((s) => s !== mine).map((s) => {
            const first = s.files.find((f) => downloads[f.key]);
            return first ? (
              <a key={s.os} href={`#${s.os}`} className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary">
                <OsIcon os={s.os} size={14} /> {s.name}
              </a>
            ) : (
              <span key={s.os} className="inline-flex items-center gap-1.5 opacity-60">
                <OsIcon os={s.os} size={14} /> {s.name} (soon)
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
