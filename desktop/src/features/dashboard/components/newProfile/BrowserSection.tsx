"use client";

import { useEffect, useState } from "react";
import { Check, Copy, RefreshCw } from "lucide-react";
import { FaAndroid, FaApple, FaLinux, FaWindows } from "react-icons/fa";
import { useProfileStore, type OS } from "@/store/createNewProfileStore";
import { ENGINES, engineVersions, type Engine } from "@/constants/engines";
import { cn } from "@/lib/utils";
import { FormRow, Segmented, Select, inputClass } from "./fields";
import EngineIcon from "@/components/brand/EngineIcon";

const OS_OPTIONS: { value: OS; label: string; icon: React.ReactNode }[] = [
  { value: "windows", label: "Windows", icon: <FaWindows size={13} /> },
  { value: "mac", label: "macOS", icon: <FaApple size={14} /> },
  { value: "linux", label: "Linux", icon: <FaLinux size={14} /> },
  { value: "android", label: "Android", icon: <FaAndroid size={14} /> },
  { value: "ios", label: "iOS", icon: <FaApple size={14} /> },
];

export default function BrowserSection() {
  const engine = useProfileStore((s) => s.engine);
  const engineVersion = useProfileStore((s) => s.engineVersion);
  const os = useProfileStore((s) => s.os);
  const userAgent = useProfileStore((s) => s.userAgent);
  const set = useProfileStore((s) => s.set);
  const regenerateUserAgent = useProfileStore((s) => s.regenerateUserAgent);
  const [copied, setCopied] = useState(false);
  const [installedMajors, setInstalledMajors] = useState<number[]>([]);
  // Chrome's real stable version from Google, when online (else the date estimate)
  const [liveStable, setLiveStable] = useState<number | null>(null);

  // DiceCore engines downloaded on this computer
  useEffect(() => {
    void window.dicelogin?.engines?.list().then((r) => {
      if (!r.ok) return;
      setInstalledMajors(r.data.installed.map((e) => e.major));
      setLiveStable(r.data.available.find((a) => a.stable)?.major ?? null);
    });
  }, []);
  const versions = engine === "chromium" && liveStable ? engineVersions("chromium", liveStable) : ENGINES[engine].versions;

  // প্রথম mount-এ (client-এ) UA তৈরি
  useEffect(() => {
    if (!useProfileStore.getState().userAgent) regenerateUserAgent();
  }, [regenerateUserAgent]);

  const copy = async () => {
    await navigator.clipboard.writeText(userAgent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div className="divide-y divide-border">
      <FormRow label="Browser" hint="The browser this profile opens in.">
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(ENGINES) as Engine[]).map((key) => {
            const e = ENGINES[key];
            const active = engine === key;
            return (
              <button
                key={key}
                type="button"
                disabled={!e.available}
                onClick={() => set({ engine: key, engineVersion: "auto" })}
                title={e.note}
                className={cn(
                  "flex items-center gap-3 rounded-lg border p-3 text-left transition-colors",
                  active ? "border-primary bg-primary-soft/50" : "border-border hover:bg-accent/60",
                  !e.available && "cursor-not-allowed opacity-60 hover:bg-transparent",
                )}
              >
                <EngineIcon engine={key} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    {e.name}
                    {!e.available && (
                      <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Soon
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">{e.engine} engine</span>
                </span>
                {active && <Check size={16} className="text-primary" />}
              </button>
            );
          })}
        </div>
      </FormRow>

      <FormRow
        label="Version"
        hint={engine === "chromium" ? "Auto uses the Chrome on each computer. A fixed version needs that DiceCore engine (Settings → Browser engines)." : "DiceFox uses the Firefox installed on this computer."}
        htmlFor="engine-version"
      >
        <Select
          id="engine-version"
          value={engineVersion}
          onChange={(v) => set({ engineVersion: v })}
          options={[
            { value: "auto", label: engine === "chromium" ? "Auto (this computer’s Chrome)" : "Auto (installed Firefox)" },
            ...(engine === "chromium"
              ? [...new Set([...installedMajors, ...versions])]
                  .sort((a, b) => b - a)
                  .map((v) => ({ value: String(v), label: `${ENGINES[engine].name} ${v}${installedMajors.includes(v) ? "" : " (not downloaded here)"}` }))
              : versions.map((v) => ({ value: String(v), label: `${ENGINES[engine].name} ${v}` }))),
          ]}
        />
      </FormRow>

      <FormRow label="Operating system" hint="Which device the profile reports itself as.">
        <Segmented ariaLabel="Operating system" value={os} onChange={(v) => set({ os: v })} options={OS_OPTIONS} />
      </FormRow>

      <FormRow label="User-Agent" hint="Generated from the browser and system above. You can edit it.">
        <textarea
          value={userAgent}
          onChange={(e) => set({ userAgent: e.target.value })}
          rows={2}
          spellCheck={false}
          className={cn(inputClass, "h-auto resize-none py-2 font-mono text-xs leading-relaxed")}
        />
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={regenerateUserAgent}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <RefreshCw size={13} /> Regenerate
          </button>
          <button
            type="button"
            onClick={copy}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            {copied ? <Check size={13} className="text-success" /> : <Copy size={13} />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </FormRow>
    </div>
  );
}
