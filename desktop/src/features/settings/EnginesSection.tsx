"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Download, Loader2, Trash2 } from "lucide-react";
import { btn } from "@/components/common/buttons";
import EngineIcon from "@/components/brand/EngineIcon";

type Kind = DiceLoginEngineKind;
type Lists = Record<Kind, { installed: DiceLoginEngine[]; available: DiceLoginEngineOffer[] }> & {
  /** DiceFox's stealth engine offered for this computer */
  stealth: { major: number; version: string } | null;
};
const NAME: Record<Kind, string> = { chromium: "DiceCore", firefox: "DiceFox" };
const SOURCE: Record<Kind, string> = { chromium: "Chrome for Testing builds from Google", firefox: "Firefox builds from Mozilla" };

/**
 * Settings → Browser engines: DiceLogin downloads DiceCore and DiceFox itself and keeps them up to date.
 * Here people can see them, download another version, free up space, or turn updates off.
 */
export default function EnginesSection() {
  const api = typeof window !== "undefined" ? window.dicelogin?.engines : undefined;
  const [lists, setLists] = useState<Lists | null>(null);
  const [progress, setProgress] = useState<Record<string, DiceLoginEngineProgress>>({});
  const [settings, setSettings] = useState<DiceLoginEngineSettings | null>(null);

  const load = useCallback(async () => {
    if (!api) return;
    const r = await api.list();
    if (r.ok) {
      setLists({
        chromium: { installed: r.data.installed, available: r.data.available },
        firefox: r.data.firefox ?? { installed: [], available: [] },
        stealth: r.data.firefox?.stealth ?? null,
      });
    }
    setSettings((await api.settings?.()) ?? null);
  }, [api]);

  useEffect(() => {
    if (!api) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
    return api.onProgress((p) => {
      const key = `${p.engine}/${p.major}`;
      setProgress((s) => ({ ...s, [key]: p }));
      if (p.stage === "extract" && p.percent >= 100) {
        setProgress((s) => {
          const n = { ...s };
          delete n[key];
          return n;
        });
        void load();
      }
    });
  }, [api, load]);

  if (!api) return <p className="text-sm text-muted-foreground">Available in the DiceLogin desktop app.</p>;
  if (!lists) return <Loader2 size={16} className="animate-spin text-muted-foreground" />;

  const install = async (engine: Kind, major: number) => {
    setProgress((s) => ({ ...s, [`${engine}/${major}`]: { engine, major, stage: "download", percent: 0 } }));
    const r = await api.install(major, engine);
    setProgress((s) => {
      const n = { ...s };
      delete n[`${engine}/${major}`];
      return n;
    });
    if (!r.ok) toast.error(r.error);
    await load();
  };

  const installStealth = async () => {
    if (!api.installStealth || !lists.stealth) return;
    const key = `firefox/${lists.stealth.major}`;
    setProgress((s) => ({ ...s, [key]: { engine: "firefox", major: lists.stealth!.major, stage: "download", percent: 0 } }));
    const r = await api.installStealth();
    setProgress((s) => {
      const n = { ...s };
      delete n[key];
      return n;
    });
    if (!r.ok) toast.error(r.error);
    await load();
  };

  const remove = async (engine: Kind, e: DiceLoginEngine) => {
    const r = await api.remove(e.version, engine);
    if (r.ok) toast.success(`${NAME[engine]} ${e.major} removed — it downloads again when a profile needs it`);
    else toast.error(r.error);
    await load();
  };

  const change = async (next: Partial<DiceLoginEngineSettings>) => {
    const s = await api.setSettings?.(next);
    if (s) setSettings(s);
  };

  const total = [...lists.chromium.installed, ...lists.firefox.installed].reduce((n, e) => n + e.sizeMb, 0);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        DiceLogin downloads its browsers itself and keeps them up to date — nothing to install. A profile set to a fixed
        version runs exactly that version; profiles on Auto use the newest one. Engines not used for 30 days are removed.
        {total > 0 && <span className="text-foreground"> Using {(total / 1024).toFixed(1)} GB.</span>}
      </p>

      {(["chromium", "firefox"] as const).map((engine) => {
        const { available } = lists[engine];
        const installed = lists[engine].installed.filter((e) => !e.stealth);
        const stealthHere = lists.firefox.installed.find((e) => e.stealth);
        const stealthProgress = lists.stealth ? progress[`firefox/${lists.stealth.major}`] : undefined;
        return (
          <div key={engine} className="space-y-2">
            <h4 className="flex items-center gap-2 text-sm font-medium text-foreground">
              <EngineIcon engine={engine} size={16} /> {NAME[engine]}
              <span className="text-xs font-normal text-muted-foreground">· {SOURCE[engine]}</span>
            </h4>
            <ul className="divide-y divide-border rounded-md border border-border">
              {engine === "firefox" && settings?.stealthFox !== false && (lists.stealth || stealthHere) && (
                <li className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                  <span className="w-32 font-medium text-foreground">
                    {NAME.firefox} {(stealthHere ?? lists.stealth)!.major}
                    <span className="ml-1.5 rounded-sm bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">Stealth</span>
                  </span>
                  <span className="flex-1 text-xs text-muted-foreground">
                    {stealthHere
                      ? `Ready · ${stealthHere.version} · ${stealthHere.sizeMb} MB${lists.stealth && lists.stealth.version !== stealthHere.version ? ` · update to ${lists.stealth.version}` : ""}`
                      : `${lists.stealth!.version} · about 1.3 GB · downloads when a profile on Auto needs it`}
                  </span>
                  {stealthProgress ? (
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 size={13} className="animate-spin" />
                      {stealthProgress.stage === "extract" ? "Unpacking…" : `Downloading ${stealthProgress.percent}%`}
                    </span>
                  ) : stealthHere && (!lists.stealth || stealthHere.version === lists.stealth.version) ? (
                    <button type="button" onClick={() => void remove("firefox", stealthHere)} className={`${btn.ghost} h-8 hover:text-destructive`}>
                      <Trash2 size={14} /> Remove
                    </button>
                  ) : api.installStealth ? (
                    <button type="button" onClick={() => void installStealth()} className={`${btn.secondary} h-8`}>
                      <Download size={14} /> {stealthHere ? "Update" : "Download"}
                    </button>
                  ) : null}
                </li>
              )}
              {available.length === 0 && installed.length === 0 && (
                <li className="px-3 py-2.5 text-sm text-muted-foreground">Couldn’t list the versions. Check the internet connection.</li>
              )}
              {available.map((a) => {
                const have = installed.find((e) => e.major === a.major);
                const p = progress[`${engine}/${a.major}`];
                return (
                  <li key={a.major} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                    <span className="w-32 font-medium text-foreground">
                      {NAME[engine]} {a.major}
                      {a.stable && <span className="ml-1.5 rounded-sm bg-success/10 px-1.5 py-0.5 text-[11px] font-medium text-success">Stable</span>}
                    </span>
                    <span className="flex-1 text-xs text-muted-foreground">
                      {have ? `Ready · ${have.version} · ${have.sizeMb} MB${have.version !== a.version ? ` · update to ${a.version}` : ""}` : `${a.version} · downloads when a profile needs it`}
                    </span>
                    {p ? (
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 size={13} className="animate-spin" />
                        {p.stage === "extract" ? "Unpacking…" : `Downloading ${p.percent}%`}
                      </span>
                    ) : have && have.version === a.version ? (
                      <button type="button" onClick={() => void remove(engine, have)} className={`${btn.ghost} h-8 hover:text-destructive`}>
                        <Trash2 size={14} /> Remove
                      </button>
                    ) : (
                      <button type="button" onClick={() => void install(engine, a.major)} className={`${btn.secondary} h-8`}>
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
                    <span className="w-32 font-medium text-foreground">
                      {NAME[engine]} {e.major}
                    </span>
                    <span className="flex-1 text-xs text-muted-foreground">
                      {e.version} · {e.sizeMb} MB · no longer offered
                    </span>
                    <button type="button" onClick={() => void remove(engine, e)} className={`${btn.ghost} h-8 hover:text-destructive`}>
                      <Trash2 size={14} /> Remove
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        );
      })}

      {settings && (
        <div className="space-y-2.5 rounded-md border border-border p-3">
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5" checked={settings.autoUpdateEngines} onChange={(e) => void change({ autoUpdateEngines: e.target.checked })} />
            <span>
              <span className="font-medium text-foreground">Update automatically</span>
              <span className="block text-xs text-muted-foreground">New versions and security fixes download in the background; open profiles aren’t affected.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5" checked={settings.stealthFox !== false} onChange={(e) => void change({ stealthFox: e.target.checked })} />
            <span>
              <span className="font-medium text-foreground">Stealth DiceFox engine</span>
              <span className="block text-xs text-muted-foreground">
                DiceFox profiles on Auto open in a Firefox that sets the time zone, screen, CPU, graphics card, fonts and voices
                inside the browser itself (Camoucat, about 1.3 GB). Off: the standard DiceFox, which can&apos;t change the time zone.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5" checked={settings.useSystemBrowsers} onChange={(e) => void change({ useSystemBrowsers: e.target.checked })} />
            <span>
              <span className="font-medium text-foreground">Use the Chrome and Firefox installed on this computer</span>
              <span className="block text-xs text-muted-foreground">
                Advanced. Profiles on Auto then open with them, and their version follows that browser’s own updates.
              </span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
