"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Download, Loader2, Trash2 } from "lucide-react";
import { btn } from "@/components/common/buttons";

type Progress = { major: number; stage: string; percent: number };

/** Settings → Browser engines: download / remove DiceCore versions (official Chrome for Testing builds) */
export default function EnginesSection() {
  const api = typeof window !== "undefined" ? window.dicelogin?.engines : undefined;
  const [installed, setInstalled] = useState<DiceLoginEngine[]>([]);
  const [available, setAvailable] = useState<DiceLoginEngineOffer[]>([]);
  const [progress, setProgress] = useState<Record<number, Progress>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!api) return;
    const r = await api.list();
    if (r.ok) {
      setInstalled(r.data.installed);
      setAvailable(r.data.available);
    }
    setLoading(false);
  }, [api]);

  useEffect(() => {
    if (!api) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
    return api.onProgress((p) => setProgress((s) => ({ ...s, [p.major]: p })));
  }, [api, load]);

  if (!api) return <p className="text-sm text-muted-foreground">Available in the DiceLogin desktop app.</p>;

  const install = async (major: number) => {
    setProgress((s) => ({ ...s, [major]: { major, stage: "download", percent: 0 } }));
    const r = await api.install(major);
    setProgress((s) => {
      const n = { ...s };
      delete n[major];
      return n;
    });
    if (r.ok) toast.success(`DiceCore ${major} is ready`);
    else toast.error(r.error);
    await load();
  };

  const remove = async (e: DiceLoginEngine) => {
    const r = await api.remove(e.version);
    if (r.ok) toast.success(`DiceCore ${e.major} removed`);
    else toast.error(r.error);
    await load();
  };

  if (loading) return <Loader2 size={16} className="animate-spin text-muted-foreground" />;

  const installedMajors = new Set(installed.map((e) => e.major));

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border rounded-md border border-border">
        {available.length === 0 && installed.length === 0 && (
          <li className="px-3 py-2.5 text-sm text-muted-foreground">Couldn’t reach Google to list versions. Check your connection.</li>
        )}
        {available.map((a) => {
          const have = installed.find((e) => e.major === a.major);
          const p = progress[a.major];
          return (
            <li key={a.major} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
              <span className="w-28 font-medium text-foreground">
                DiceCore {a.major}
                {a.stable && <span className="ml-1.5 rounded-sm bg-success/10 px-1.5 py-0.5 text-[11px] font-medium text-success">Stable</span>}
              </span>
              <span className="flex-1 text-xs text-muted-foreground">
                {have ? `Downloaded · ${have.version} · ${have.sizeMb} MB${have.version !== a.version ? ` · update to ${a.version}` : ""}` : a.version}
              </span>
              {p ? (
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 size={13} className="animate-spin" />
                  {p.stage === "extract" ? "Unpacking…" : `Downloading ${p.percent}%`}
                </span>
              ) : have && have.version === a.version ? (
                <button type="button" onClick={() => void remove(have)} className={`${btn.ghost} h-8 hover:text-destructive`}>
                  <Trash2 size={14} /> Remove
                </button>
              ) : (
                <button type="button" onClick={() => void install(a.major)} className={`${btn.secondary} h-8`}>
                  <Download size={14} /> {have ? "Update" : "Download"}
                </button>
              )}
            </li>
          );
        })}
        {installed
          .filter((e) => !available.some((a) => a.major === e.major))
          .map((e) => (
            <li key={e.version} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <span className="w-28 font-medium text-foreground">DiceCore {e.major}</span>
              <span className="flex-1 text-xs text-muted-foreground">
                {e.version} · {e.sizeMb} MB · no longer offered
              </span>
              <button type="button" onClick={() => void remove(e)} className={`${btn.ghost} h-8 hover:text-destructive`}>
                <Trash2 size={14} /> Remove
              </button>
            </li>
          ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Official Chrome for Testing builds from Google (about 150 MB to download, 450 MB on disk each). A profile set to a
        fixed version runs exactly that version. {installedMajors.size ? "" : "Profiles on “Auto” use the Chrome installed on this computer."}
      </p>
    </div>
  );
}
