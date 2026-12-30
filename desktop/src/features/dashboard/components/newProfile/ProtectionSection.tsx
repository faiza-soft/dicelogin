"use client";

import { FlaskConical } from "lucide-react";
import { DEFAULT_PROTECTION, protectionOn, useProfileStore, type ProtectionForm } from "@/store/createNewProfileStore";
import { FormRow, Segmented } from "./fields";
import { tr } from "@/i18n/t";

const Check = ({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label className="flex cursor-pointer items-start gap-2.5 text-sm">
    <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    <span>
      <span className="text-foreground">{label}</span>
      <span className="block text-xs text-muted-foreground">{hint}</span>
    </span>
  </label>
);

const count = (v: number) => Math.min(Math.max(Math.round(v) || 0, 0), 4);

/** New profile → Protection (experimental; new DiceCore profiles start with it on) */
export default function ProtectionSection() {
  const p = useProfileStore((s) => s.protection);
  const engine = useProfileStore((s) => s.engine);
  const on = useProfileStore(protectionOn);
  const setStore = useProfileStore((s) => s.set);
  const set = (patch: Partial<ProtectionForm>) => setStore({ protection: { ...p, ...patch }, protectionAuto: false });
  const firefox = engine === "firefox";

  return (
    <div className="divide-y divide-border">
      <div className="flex gap-3 py-3 text-sm">
        <FlaskConical size={18} className="mt-0.5 shrink-0 text-warning" />
        <div className="space-y-1">
          <p className="font-medium text-foreground">{tr("Experimental")}</p>
          <p className="text-muted-foreground">
            {firefox
              ? tr("DiceFox uses Firefox's own fingerprinting protection (it randomizes canvas and other values). The choices below are for DiceCore.")
              : tr("These change values with page scripts. Most sites won't notice, but careful sites can. Each profile gets its own values, which stay the same on every visit.")}
          </p>
        </div>
      </div>

      <FormRow label={tr("Extra protection")} hint={tr("Off: the browser reports this computer's real values (still with the profile's screen, CPU, time zone and other settings).")}>
        <Segmented
          ariaLabel={tr("Extra protection")}
          value={on ? "on" : "off"}
          onChange={(v) => set({ enabled: v === "on" })}
          options={[
            { value: "off", label: tr("Off") },
            { value: "on", label: tr("On") },
          ]}
        />
      </FormRow>

      {on && !firefox && (
        <>
          <FormRow label={tr("Drawing and sound")} hint={tr("Tiny changes no one sees or hears, so sites can't recognise this computer by them.")}>
            <div className="space-y-2 pt-1">
              <Check label={tr("Canvas")} hint={tr("Pictures pages draw and read back")} checked={p.canvas} onChange={(v) => set({ canvas: v })} />
              <Check label={tr("WebGL pictures")} hint={tr("3D drawings read back. Some sites notice this change.")} checked={p.webglImage} onChange={(v) => set({ webglImage: v })} />
              <Check label={tr("Audio")} hint={tr("Sound processed without playing it")} checked={p.audio} onChange={(v) => set({ audio: v })} />
              <Check label={tr("Element sizes")} hint={tr("Measured sizes of text and boxes")} checked={p.clientRects} onChange={(v) => set({ clientRects: v })} />
            </div>
          </FormRow>

          <FormRow label={tr("Graphics card")} hint={tr("Masked: a common card for the profile's system instead of this computer's. WebGPU is hidden too, so the two can't disagree.")}>
            <Segmented
              ariaLabel={tr("Graphics card")}
              value={p.webgl}
              onChange={(v) => set({ webgl: v })}
              options={[
                { value: "real", label: tr("Real") },
                { value: "masked", label: tr("Masked") },
              ]}
            />
          </FormRow>

          <FormRow label={tr("Memory")} hint={tr("navigator.deviceMemory (GB).")}>
            <Segmented
              ariaLabel={tr("Memory")}
              value={p.deviceMemory === null ? "real" : String(p.deviceMemory)}
              onChange={(v) => set({ deviceMemory: v === "real" ? null : (Number(v) as ProtectionForm["deviceMemory"]) })}
              options={[
                { value: "real", label: tr("Real") },
                { value: "2", label: "2" },
                { value: "4", label: "4" },
                { value: "8", label: "8" },
              ]}
            />
          </FormRow>

          <FormRow label={tr("Battery")} hint={tr("A plugged-in computer: full and charging.")}>
            <Segmented
              ariaLabel={tr("Battery")}
              value={p.battery}
              onChange={(v) => set({ battery: v })}
              options={[
                { value: "real", label: tr("Real") },
                { value: "desktop", label: tr("Plugged in") },
              ]}
            />
          </FormRow>

          <FormRow label={tr("Connection")} hint={tr("Masked: an ordinary fast connection, instead of this computer's speed and type.")}>
            <Segmented
              ariaLabel={tr("Connection")}
              value={p.network}
              onChange={(v) => set({ network: v })}
              options={[
                { value: "real", label: tr("Real") },
                { value: "masked", label: tr("Masked") },
              ]}
            />
          </FormRow>

          <FormRow label={tr("Speech voices")} hint={tr("Hide voices that belong to another system (e.g. Windows voices in a Mac profile).")}>
            <Segmented
              ariaLabel={tr("Speech voices")}
              value={p.voices}
              onChange={(v) => set({ voices: v })}
              options={[
                { value: "os", label: tr("Match the system") },
                { value: "real", label: tr("Real") },
              ]}
            />
          </FormRow>

          <FormRow label={tr("Cameras and microphones")} hint={tr("How many a site sees before it asks for permission.")}>
            <div className="space-y-2">
              <Segmented
                ariaLabel={tr("Cameras and microphones")}
                value={p.mediaDevices ? "custom" : "real"}
                onChange={(v) => set({ mediaDevices: v === "custom" ? { audioinput: 1, audiooutput: 1, videoinput: 1 } : null })}
                options={[
                  { value: "real", label: tr("Real") },
                  { value: "custom", label: tr("Custom") },
                ]}
              />
              {p.mediaDevices && (
                <div className="flex flex-wrap gap-3 text-sm">
                  {(
                    [
                      ["audioinput", tr("Microphones")],
                      ["audiooutput", tr("Speakers")],
                      ["videoinput", tr("Cameras")],
                    ] as const
                  ).map(([k, label]) => (
                    <label key={k} className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={4}
                        className="h-8 w-14 rounded-md border border-input bg-card px-2"
                        value={p.mediaDevices![k]}
                        onChange={(e) => set({ mediaDevices: { ...p.mediaDevices!, [k]: count(Number(e.target.value)) } })}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              )}
            </div>
          </FormRow>

          <div className="py-3">
            <button
              type="button"
              onClick={() => setStore({ protection: { ...DEFAULT_PROTECTION, enabled: true }, protectionAuto: false })}
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {tr("Back to the recommended choices")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
