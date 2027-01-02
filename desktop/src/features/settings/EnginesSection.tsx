"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { CircleCheck, Download, Loader2, RefreshCw, Trash2, TriangleAlert } from "lucide-react";
import { btn } from "@/components/common/buttons";
import EngineIcon from "@/components/brand/EngineIcon";
import { tr, trn } from "@/i18n/t";

type Kind = DiceLoginEngineKind;
type Lists = Record<Kind, { installed: DiceLoginEngine[]; available: DiceLoginEngineOffer[] }> & {
  /** the stealth engines offered for this computer */
  stealth: Record<Kind, { major: number; version: string } | null>;
};
const NAME: Record<Kind, string> = { chromium: "DiceCore", firefox: "DiceFox" };
const SOURCE: Record<Kind, string> = { chromium: tr("Chrome for Testing builds from Google"), firefox: tr("Firefox builds from Mozilla") };
const STEALTH_NEEDED: Record<Kind, (version: string) => string> = {
  chromium: (version) => tr("{version} · about 200 MB · downloads when a profile on Auto needs it", { version }),
  firefox: (version) => tr("{version} · about 1.3 GB · downloads when a profile on Auto needs it", { version }),
};
/** a standard and a stealth engine can have the same version number */
const keyOf = (p: { engine: Kind; major: number; stealth?: boolean }) => `${p.engine}/${p.major}${p.stealth ? "/stealth" : ""}`;
const MODES: { value: DiceLoginEngineSettings["engineUpdates"]; label: string; hint: string }[] = [
  { value: "ask", label: tr("Ask me about new versions"), hint: tr("Security fixes download by themselves; a new version waits until you press Update.") },
  { value: "auto", label: tr("Update automatically"), hint: tr("New versions and security fixes download in the background; open profiles aren’t affected.") },
  { value: "off", label: tr("Don't update in the background"), hint: tr("Nothing downloads until you press Update here. Security fixes wait too.") },
];

/**
 * Settings → Browser engines: DiceLogin downloads DiceCore and DiceFox itself and keeps them up to date.
 * Here people can see them, download another version, free up space, or turn updates off.
 */
export default function EnginesSection() {
  const api = typeof window !== "undefined" ? window.dicelogin?.engines : undefined;
  const [lists, setLists] = useState<Lists | null>(null);
  const [progress, setProgress] = useState<Record<string, DiceLoginEngineProgress>>({});
  const [settings, setSettings] = useState<DiceLoginEngineSettings | null>(null);

  const [check, setCheck] = useState<DiceLoginEngineCheck | null>(null);

  const load = useCallback(async () => {
    if (!api) return;
    const r = await api.list();
    if (r.ok) {
      setLists({
        chromium: { installed: r.data.installed, available: r.data.available },
        firefox: r.data.firefox ?? { installed: [], available: [] },
        stealth: { chromium: r.data.stealth ?? null, firefox: r.data.firefox?.stealth ?? null },
      });
    }
    setSettings((await api.settings?.()) ?? null);
    const c = await api.checkStatus?.();
    if (!c?.ok) return;
    setCheck(c.data);
    // one that started before this page opened: wait for its result (it isn't started twice)
    if (c.data.checking) {
      const done = await api.check?.();
      if (done?.ok) setCheck(done.data);
    }
  }, [api]);

  useEffect(() => {
    if (!api) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
    return api.onProgress((p) => {
      const key = keyOf(p);
      setProgress((s) => ({ ...s, [key]: p }));
      if (p.stage === "failed" || (p.stage === "extract" && p.percent >= 100)) {
        setProgress((s) => {
          const n = { ...s };
          delete n[key];
          return n;
        });
        void load();
      }
    });
  }, [api, load]);

  if (!api) return <p className="text-sm text-muted-foreground">{tr("Available in the DiceLogin desktop app.")}</p>;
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

  const installStealth = async (engine: Kind) => {
    const offer = lists.stealth[engine];
    if (!api.installStealth || !offer) return;
    const start = { engine, major: offer.major, stealth: true, stage: "download", percent: 0 };
    const key = keyOf(start);
    setProgress((s) => ({ ...s, [key]: start }));
    const r = await api.installStealth(engine);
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
    if (r.ok) toast.success(tr("{value} {major} removed — it downloads again when a profile needs it", { value: NAME[engine], major: e.major }));
    else toast.error(r.error);
    await load();
  };

  const checkNow = async () => {
    if (!api.check) return;
    setCheck((c) => ({ checkedAt: c?.checkedAt ?? null, failed: false, updates: c?.updates ?? [], checking: true }));
    const r = await api.check();
    if (r.ok) setCheck(r.data);
    else {
      setCheck((c) => c && { ...c, checking: false });
      toast.error(r.error);
    }
    await load();
  };

  const change = async (next: Partial<DiceLoginEngineSettings>) => {
    const s = await api.setSettings?.(next);
    if (s) setSettings(s);
  };

  const changeMode = async (engineUpdates: DiceLoginEngineSettings["engineUpdates"]) => {
    await change({ engineUpdates });
    await checkNow();
  };

  const total = [...lists.chromium.installed, ...lists.firefox.installed].reduce((n, e) => n + e.sizeMb, 0);

  const stealthOn: Record<Kind, boolean> = { chromium: settings?.stealthCore === true, firefox: settings?.stealthFox !== false };
  const stealthUpdate = (engine: Kind) => {
    const offer = lists.stealth[engine];
    const { installed } = lists[engine];
    return stealthOn[engine] && !!offer && installed.some((e) => e.stealth) && !installed.some((e) => e.version === offer.version) ? 1 : 0;
  };

  // installed engines with a newer build, and a newer stable version than any here
  const updates =
    (["chromium", "firefox"] as const).reduce((n, engine) => {
      const here = lists[engine].installed.filter((e) => !e.stealth);
      return (
        n +
        lists[engine].available.filter((a) => {
          const have = here.find((e) => e.major === a.major);
          return have ? have.version !== a.version : a.stable && here.length > 0 && here.every((e) => e.major < a.major);
        }).length
      );
    }, 0) + stealthUpdate("chromium") + stealthUpdate("firefox");

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        {tr("DiceLogin downloads its browsers itself and keeps them up to date — nothing to install. A profile set to a fixed version runs exactly that version; profiles on Auto use the newest one. Engines not used for 30 days are removed.")}
        {total > 0 && <span className="text-foreground"> {tr("Using {value} GB.", { value: (total / 1024).toFixed(1) })}</span>}
      </p>

      {api.check && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-border px-3 py-2.5 text-sm">
          <span role="status" className="flex flex-1 items-center gap-1.5 text-muted-foreground">
            {check?.checking ? (
              <>
                <Loader2 size={14} className="animate-spin" /> {tr("Checking for updates…")}
              </>
            ) : check?.failed ? (
              <>
                <TriangleAlert size={14} className="text-warning" /> {tr("Some browser updates couldn't be checked or downloaded. DiceLogin tries again later.")}
              </>
            ) : updates > 0 ? (
              <>
                <Download size={14} className="text-primary" /> {trn(updates, "{n} browser update is available.", "{n} browser updates are available.")}
              </>
            ) : check?.checkedAt ? (
              <>
                <CircleCheck size={14} className="text-success" /> {tr("Your browsers are up to date")} ·{" "}
                {tr("checked {time}", { time: new Date(check.checkedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) })}
              </>
            ) : (
              tr("Not checked for updates yet.")
            )}
          </span>
          <button type="button" onClick={() => void checkNow()} disabled={!!check?.checking} className={`${btn.secondary} h-8`}>
            <RefreshCw size={14} /> {tr("Check for updates")}
          </button>
        </div>
      )}

      {(["chromium", "firefox"] as const).map((engine) => {
        const { available } = lists[engine];
        const installed = lists[engine].installed.filter((e) => !e.stealth);
        const stealthHere = lists[engine].installed.find((e) => e.stealth);
        const stealthOffer = lists.stealth[engine];
        const stealthProgress = stealthOffer ? progress[keyOf({ engine, major: stealthOffer.major, stealth: true })] : undefined;
        return (
          <div key={engine} className="space-y-2">
            <h4 className="flex items-center gap-2 text-sm font-medium text-foreground">
              <EngineIcon engine={engine} size={16} /> {NAME[engine]}
              <span className="text-xs font-normal text-muted-foreground">· {SOURCE[engine]}</span>
            </h4>
            <ul className="divide-y divide-border rounded-md border border-border">
              {stealthOn[engine] && (stealthOffer || stealthHere) && (
                <li className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                  <span className="w-32 font-medium text-foreground">
                    {NAME[engine]} {(stealthHere ?? stealthOffer)!.major}
                    <span className="ml-1.5 rounded-sm bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">{tr("Stealth")}</span>
                  </span>
                  <span className="flex-1 text-xs text-muted-foreground">
                    {stealthHere
                      ? tr("Ready · {version} · {sizeMb} MB{value}", { version: stealthHere.version, sizeMb: stealthHere.sizeMb, value: stealthOffer && stealthOffer.version !== stealthHere.version ? ` · update to ${stealthOffer.version}` : "" })
                      : STEALTH_NEEDED[engine](stealthOffer!.version)}
                  </span>
                  {stealthProgress ? (
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 size={13} className="animate-spin" />
                      {stealthProgress.stage === "extract" ? tr("Unpacking…") : tr("Downloading {percent}%", { percent: stealthProgress.percent })}
                    </span>
                  ) : stealthHere && (!stealthOffer || stealthHere.version === stealthOffer.version) ? (
                    <button type="button" onClick={() => void remove(engine, stealthHere)} className={`${btn.ghost} h-8 hover:text-destructive`}>
                      <Trash2 size={14} /> {tr("Remove")}
                    </button>
                  ) : api.installStealth ? (
                    <button type="button" onClick={() => void installStealth(engine)} className={`${btn.secondary} h-8`}>
                      <Download size={14} /> {stealthHere ? tr("Update") : tr("Download")}
                    </button>
                  ) : null}
                </li>
              )}
              {available.length === 0 && installed.length === 0 && (
                <li className="px-3 py-2.5 text-sm text-muted-foreground">{tr("Couldn’t list the versions. Check the internet connection.")}</li>
              )}
              {available.map((a) => {
                const have = installed.find((e) => e.major === a.major);
                const p = progress[`${engine}/${a.major}`];
                return (
                  <li key={a.major} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                    <span className="w-32 font-medium text-foreground">
                      {NAME[engine]} {a.major}
                      {a.stable && <span className="ml-1.5 rounded-sm bg-success/10 px-1.5 py-0.5 text-[11px] font-medium text-success">{tr("Stable")}</span>}
                    </span>
                    <span className="flex-1 text-xs text-muted-foreground">
                      {have ? tr("Ready · {version} · {sizeMb} MB{value}", { version: have.version, sizeMb: have.sizeMb, value: have.version !== a.version ? ` · update to ${a.version}` : "" }) : tr("{version} · downloads when a profile needs it", { version: a.version })}
                    </span>
                    {p ? (
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 size={13} className="animate-spin" />
                        {p.stage === "extract" ? tr("Unpacking…") : tr("Downloading {percent}%", { percent: p.percent })}
                      </span>
                    ) : have && have.version === a.version ? (
                      <button type="button" onClick={() => void remove(engine, have)} className={`${btn.ghost} h-8 hover:text-destructive`}>
                        <Trash2 size={14} /> {tr("Remove")}
                      </button>
                    ) : (
                      <button type="button" onClick={() => void install(engine, a.major)} className={`${btn.secondary} h-8`}>
                        <Download size={14} /> {have ? tr("Update") : tr("Download")}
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
                      {tr("{version} · {sizeMb} MB · no longer offered", { version: e.version, sizeMb: e.sizeMb })}
                    </span>
                    <button type="button" onClick={() => void remove(engine, e)} className={`${btn.ghost} h-8 hover:text-destructive`}>
                      <Trash2 size={14} /> {tr("Remove")}
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        );
      })}

      {settings && (
        <div className="space-y-2.5 rounded-md border border-border p-3">
          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-sm font-medium text-foreground">{tr("Browser updates")}</legend>
            {MODES.map((m) => (
              <label key={m.value} className="flex items-start gap-2.5 text-sm">
                <input type="radio" name="engine-updates" className="mt-0.5" checked={settings.engineUpdates === m.value} onChange={() => void changeMode(m.value)} />
                <span>
                  <span className="font-medium text-foreground">{m.label}</span>
                  <span className="block text-xs text-muted-foreground">{m.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {(stealthOn.chromium || lists.stealth.chromium || lists.chromium.installed.some((e) => e.stealth)) && (
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" className="mt-0.5" checked={stealthOn.chromium} onChange={(e) => void change({ stealthCore: e.target.checked })} />
              <span>
                <span className="font-medium text-foreground">{tr("Stealth DiceCore engine")}</span>
                <span className="block text-xs text-muted-foreground">
                  {tr("DiceCore profiles on Auto open in DiceLogin's own Chromium, which changes the canvas, sound, fonts, CPU, memory and graphics card inside the browser itself (about 200 MB). Sites may see a changed fingerprint once. Off: Chrome for Testing.")}
                </span>
              </span>
            </label>
          )}
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5" checked={settings.stealthFox !== false} onChange={(e) => void change({ stealthFox: e.target.checked })} />
            <span>
              <span className="font-medium text-foreground">{tr("Stealth DiceFox engine")}</span>
              <span className="block text-xs text-muted-foreground">
                {tr("DiceFox profiles on Auto open in a Firefox that sets the time zone, screen, CPU, graphics card, fonts and voices inside the browser itself (Camoucat, about 1.3 GB). Off: the standard DiceFox, which can't change the time zone.")}
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5" checked={settings.useSystemBrowsers} onChange={(e) => void change({ useSystemBrowsers: e.target.checked })} />
            <span>
              <span className="font-medium text-foreground">{tr("Use the Chrome and Firefox installed on this computer")}</span>
              <span className="block text-xs text-muted-foreground">
                {tr("Advanced. Profiles on Auto then open with them, and their version follows that browser’s own updates.")}
              </span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
