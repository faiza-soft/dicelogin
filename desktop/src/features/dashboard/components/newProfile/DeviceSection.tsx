"use client";

import { useProfileStore } from "@/store/createNewProfileStore";
import { FormRow, Segmented, Select } from "./fields";
import { tr } from "@/i18n/t";

// Applied natively by the launcher (DevTools on DiceCore, prefs on DiceFox) — see electron/fingerprint.ts

const SCREENS: Record<string, string[]> = {
  windows: ["1920x1080", "1366x768", "1536x864", "1440x900", "1600x900", "2560x1440", "1280x720", "3840x2160"],
  mac: ["1440x900", "1512x982", "1728x1117", "1680x1050", "1920x1080", "2560x1440"],
  linux: ["1920x1080", "1366x768", "2560x1440", "1600x900", "1280x1024"],
  android: ["412x915", "393x873", "360x800", "384x854"],
  ios: ["390x844", "393x852", "430x932", "375x812"],
};
const DPRS = ["1", "1.25", "1.5", "2", "2.625", "3"];
const CORES = ["2", "4", "6", "8", "10", "12", "16", "20", "24", "32"];

export default function DeviceSection() {
  const s = useProfileStore();
  const set = s.set;
  const firefox = s.engine === "firefox";
  const phone = s.os === "android" || s.os === "ios";
  const sizes = SCREENS[s.os] ?? SCREENS.windows;

  return (
    <div className="divide-y divide-border">
      {s.os !== "windows" && (
        <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          {tr("This profile says it runs on")} {s.os === "mac" ? "macOS" : s.os === "linux" ? "Linux" : s.os === "android" ? "Android" : "iOS"}{tr(". The user-agent, platform and Client Hints all match that, but fonts and graphics still come from this Windows computer — careful sites can notice. Windows profiles are the most consistent here.")}
        </p>
      )}
      {phone && (
        <FormRow
          label={tr("Mobile view")}
          hint={
            s.mobileView
              ? tr("Opens as a phone in the middle of the window: the sites’ mobile version, and clicks work as taps.")
              : tr("Opens as an ordinary window. Sites still see an Android / iOS user-agent and touch, but not a phone’s screen — they may show their desktop version.")
          }
        >
          <Segmented<"on" | "off">
            ariaLabel={tr("Mobile view")}
            value={s.mobileView ? "on" : "off"}
            onChange={(v) => set({ mobileView: v === "on" })}
            options={[
              { value: "on", label: tr("On") },
              { value: "off", label: tr("Off") },
            ]}
          />
        </FormRow>
      )}
      <FormRow label={tr("Screen")} hint={
          phone && s.mobileView
            ? tr("Sites see a phone’s screen and show their mobile version. “Real” is the usual size for this kind of phone.")
            : tr("Screen size and pixel ratio sites see. The window itself stays as you size it.")
        }>
        <div className="space-y-2">
          <Segmented<"real" | "custom">
            ariaLabel={tr("Screen")}
            value={s.screenMode}
            onChange={(v) => set({ screenMode: v })}
            options={[
              { value: "real", label: tr("Real") },
              { value: "custom", label: tr("Choose") },
            ]}
          />
          {s.screenMode === "custom" && (
            <div className="flex flex-wrap gap-2">
              <Select
                aria-label={tr("Screen size")}
                value={sizes.includes(s.screenSize) ? s.screenSize : sizes[0]}
                onChange={(v) => set({ screenSize: v })}
                className="w-44"
                options={sizes.map((v) => ({ value: v, label: v.replace("x", " × ") }))}
              />
              <Select
                aria-label={tr("Pixel ratio")}
                value={s.screenDpr}
                onChange={(v) => set({ screenDpr: v })}
                className="w-32"
                options={DPRS.map((v) => ({ value: v, label: `${v}×` }))}
              />
            </div>
          )}
          {firefox && s.screenMode === "custom" && (
            <p className="text-xs text-warning">{tr("DiceFox (Firefox) can’t report a different screen — it always shows the real one.")}{phone && s.mobileView ? tr(" Sites still get the phone view and their mobile version.") : ""}</p>
          )}
        </div>
      </FormRow>

      <FormRow label={tr("CPU cores")} hint={tr("navigator.hardwareConcurrency — how many processor cores sites see.")}>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<"real" | "custom">
            ariaLabel={tr("CPU cores")}
            value={s.cpuMode}
            onChange={(v) => set({ cpuMode: v })}
            options={[
              { value: "real", label: tr("Real") },
              { value: "custom", label: tr("Choose") },
            ]}
          />
          {s.cpuMode === "custom" && (
            <Select aria-label={tr("Cores")} value={s.cpuCores} onChange={(v) => set({ cpuCores: v })} className="w-28" options={CORES.map((v) => ({ value: v, label: v }))} />
          )}
        </div>
      </FormRow>

      <FormRow label={tr("Do Not Track")} hint={tr("The “please don’t track me” signal. Most people leave it off.")}>
        <Segmented<"default" | "on" | "off">
          ariaLabel={tr("Do Not Track")}
          value={s.dnt}
          onChange={(v) => set({ dnt: v })}
          options={[
            { value: "default", label: tr("Browser default") },
            { value: "on", label: tr("On") },
            { value: "off", label: tr("Off") },
          ]}
        />
      </FormRow>

      <FormRow label={tr("Camera & microphone")} hint={tr("Sites always have to ask first. Block stops them asking at all.")}>
        <Segmented<"allow" | "block">
          ariaLabel={tr("Camera and microphone")}
          value={s.mediaAllowed ? "allow" : "block"}
          onChange={(v) => set({ mediaAllowed: v === "allow" })}
          options={[
            { value: "allow", label: tr("Sites may ask") },
            { value: "block", label: tr("Block") },
          ]}
        />
      </FormRow>

      {firefox && (
        <FormRow label={tr("Fonts")} hint={tr("Only the fonts that come with the operating system — hides fonts you installed yourself.")}>
          <Segmented<"real" | "standard">
            ariaLabel={tr("Fonts")}
            value={s.fonts}
            onChange={(v) => set({ fonts: v })}
            options={[
              { value: "real", label: tr("All fonts") },
              { value: "standard", label: tr("Standard fonts only") },
            ]}
          />
        </FormRow>
      )}
    </div>
  );
}
