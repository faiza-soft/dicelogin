"use client";

import { useProfileStore } from "@/store/createNewProfileStore";
import { FormRow, Segmented, Select } from "./fields";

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
          This profile says it runs on {s.os === "mac" ? "macOS" : s.os === "linux" ? "Linux" : s.os === "android" ? "Android" : "iOS"}. The user-agent,
          platform and Client Hints all match that, but fonts and graphics still come from this Windows computer — careful
          sites can notice. Windows profiles are the most consistent here.
        </p>
      )}
      {phone && (
        <FormRow
          label="Mobile view"
          hint={
            s.mobileView
              ? "Opens as a phone in the middle of the window: the sites’ mobile version, and clicks work as taps."
              : "Opens as an ordinary window. Sites still see an Android / iOS user-agent and touch, but not a phone’s screen — they may show their desktop version."
          }
        >
          <Segmented<"on" | "off">
            ariaLabel="Mobile view"
            value={s.mobileView ? "on" : "off"}
            onChange={(v) => set({ mobileView: v === "on" })}
            options={[
              { value: "on", label: "On" },
              { value: "off", label: "Off" },
            ]}
          />
        </FormRow>
      )}
      <FormRow label="Screen" hint={
          phone && s.mobileView
            ? "Sites see a phone’s screen and show their mobile version. “Real” is the usual size for this kind of phone."
            : "Screen size and pixel ratio sites see. The window itself stays as you size it."
        }>
        <div className="space-y-2">
          <Segmented<"real" | "custom">
            ariaLabel="Screen"
            value={s.screenMode}
            onChange={(v) => set({ screenMode: v })}
            options={[
              { value: "real", label: "Real" },
              { value: "custom", label: "Choose" },
            ]}
          />
          {s.screenMode === "custom" && (
            <div className="flex flex-wrap gap-2">
              <Select
                aria-label="Screen size"
                value={sizes.includes(s.screenSize) ? s.screenSize : sizes[0]}
                onChange={(v) => set({ screenSize: v })}
                className="w-44"
                options={sizes.map((v) => ({ value: v, label: v.replace("x", " × ") }))}
              />
              <Select
                aria-label="Pixel ratio"
                value={s.screenDpr}
                onChange={(v) => set({ screenDpr: v })}
                className="w-32"
                options={DPRS.map((v) => ({ value: v, label: `${v}×` }))}
              />
            </div>
          )}
          {firefox && s.screenMode === "custom" && (
            <p className="text-xs text-warning">DiceFox (Firefox) can’t report a different screen — it always shows the real one.{phone && s.mobileView ? " Sites still get the phone view and their mobile version." : ""}</p>
          )}
        </div>
      </FormRow>

      <FormRow label="CPU cores" hint="navigator.hardwareConcurrency — how many processor cores sites see.">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<"real" | "custom">
            ariaLabel="CPU cores"
            value={s.cpuMode}
            onChange={(v) => set({ cpuMode: v })}
            options={[
              { value: "real", label: "Real" },
              { value: "custom", label: "Choose" },
            ]}
          />
          {s.cpuMode === "custom" && (
            <Select aria-label="Cores" value={s.cpuCores} onChange={(v) => set({ cpuCores: v })} className="w-28" options={CORES.map((v) => ({ value: v, label: v }))} />
          )}
        </div>
      </FormRow>

      <FormRow label="Do Not Track" hint="The “please don’t track me” signal. Most people leave it off.">
        <Segmented<"default" | "on" | "off">
          ariaLabel="Do Not Track"
          value={s.dnt}
          onChange={(v) => set({ dnt: v })}
          options={[
            { value: "default", label: "Browser default" },
            { value: "on", label: "On" },
            { value: "off", label: "Off" },
          ]}
        />
      </FormRow>

      <FormRow label="Camera & microphone" hint="Sites always have to ask first. Block stops them asking at all.">
        <Segmented<"allow" | "block">
          ariaLabel="Camera and microphone"
          value={s.mediaAllowed ? "allow" : "block"}
          onChange={(v) => set({ mediaAllowed: v === "allow" })}
          options={[
            { value: "allow", label: "Sites may ask" },
            { value: "block", label: "Block" },
          ]}
        />
      </FormRow>

      {firefox && (
        <FormRow label="Fonts" hint="Only the fonts that come with the operating system — hides fonts you installed yourself.">
          <Segmented<"real" | "standard">
            ariaLabel="Fonts"
            value={s.fonts}
            onChange={(v) => set({ fonts: v })}
            options={[
              { value: "real", label: "All fonts" },
              { value: "standard", label: "Standard fonts only" },
            ]}
          />
        </FormRow>
      )}
    </div>
  );
}
