"use client";

import { useProfileStore, type ClearMode, type LocationMode, type TimezoneMode, type WebRtcMode } from "@/store/createNewProfileStore";
import { ChoiceCards, FormRow, Segmented, Select } from "./fields";
import { tr } from "@/i18n/t";

// এখানে শুধু সেই setting যা browser launch-এ সত্যিই প্রয়োগ হয় (desktop app-এর launcher)
const LANGUAGES = [
  ["en-US", "English (United States)"],
  ["en-GB", "English (United Kingdom)"],
  ["bn-BD", "বাংলা (Bangladesh)"],
  ["hi-IN", "हिन्दी (India)"],
  ["ar-SA", "العربية"],
  ["de-DE", "Deutsch"],
  ["es-ES", "Español"],
  ["fr-FR", "Français"],
  ["it-IT", "Italiano"],
  ["ja-JP", "日本語"],
  ["ko-KR", "한국어"],
  ["nl-NL", "Nederlands"],
  ["pl-PL", "Polski"],
  ["pt-BR", "Português (Brasil)"],
  ["ru-RU", "Русский"],
  ["tr-TR", "Türkçe"],
  ["zh-CN", "中文 (简体)"],
].map(([value, label]) => ({ value, label }));

// Every IANA time zone the browser knows, "Europe/Berlin" → "Europe / Berlin"
const TIME_ZONES = (() => {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone");
  } catch {
    return ["UTC", "Europe/London", "Europe/Berlin", "America/New_York", "America/Los_Angeles", "Asia/Dhaka", "Asia/Tokyo"];
  }
})().map((tz) => ({ value: tz, label: tz.replace(/_/g, " ").replace(/\//g, " / ") }));

export default function PrivacySection() {
  const webrtc = useProfileStore((s) => s.webrtc);
  const languageMode = useProfileStore((s) => s.languageMode);
  const language = useProfileStore((s) => s.language);
  const timezoneMode = useProfileStore((s) => s.timezoneMode);
  const timezone = useProfileStore((s) => s.timezone);
  const locationMode = useProfileStore((s) => s.locationMode);
  const engine = useProfileStore((s) => s.engine);
  const clearOnClose = useProfileStore((s) => s.clearOnClose);
  const cloudSync = useProfileStore((s) => s.cloudSync);
  const hasProxy = useProfileStore((s) => s.proxyMode !== "none");
  const set = useProfileStore((s) => s.set);
  const firefox = engine === "firefox";

  const proxyNote = !hasProxy && (timezoneMode === "proxy" || locationMode === "proxy" || languageMode === "proxy") && (
    <p className="text-xs text-muted-foreground">{tr("No proxy on this profile — “Match the proxy” uses this computer’s own values.")}</p>
  );

  return (
    <div className="divide-y divide-border">
      <FormRow
        label={tr("Time zone")}
        hint={tr("Sites compare it with your IP address. Matching the proxy looks up where the proxy is each time the profile opens.")}
      >
        <div className="space-y-2">
          <Segmented<TimezoneMode>
            ariaLabel={tr("Time zone")}
            value={timezoneMode}
            onChange={(v) => set({ timezoneMode: v })}
            options={[
              { value: "proxy", label: tr("Match the proxy") },
              { value: "system", label: tr("This computer") },
              { value: "custom", label: tr("Choose") },
            ]}
          />
          {timezoneMode === "custom" && (
            <Select aria-label={tr("Time zone")} value={timezone} onChange={(v) => set({ timezone: v })} options={TIME_ZONES} />
          )}
          {firefox && timezoneMode !== "system" && (
            <p className="text-xs text-warning">{tr("DiceFox (Firefox) can’t change its time zone — it always uses this computer’s. Use DiceCore for this.")}</p>
          )}
        </div>
      </FormRow>

      <FormRow
        label={tr("Cloud sync")}
        hint={tr("Save sign-ins and site data (encrypted) when the profile closes, so it opens signed in on any of your team’s computers.")}
      >
        <Segmented<"on" | "off">
          ariaLabel={tr("Cloud sync")}
          value={cloudSync ? "on" : "off"}
          onChange={(v) => set({ cloudSync: v === "on" })}
          options={[
            { value: "on", label: tr("On") },
            { value: "off", label: tr("Only on this computer") },
          ]}
        />
        {cloudSync && (clearOnClose === "cookies" || clearOnClose === "all") && (
          <p className="mt-2 text-xs text-muted-foreground">{tr("This profile clears its cookies when it closes, so there is nothing to sync.")}</p>
        )}
      </FormRow>

      <FormRow
        label={tr("When closed")}
        hint={tr("Clear data from this computer every time the profile closes. Imported cookies are added again next time.")}
      >
        <Select
          aria-label={tr("When closed")}
          value={clearOnClose}
          onChange={(v) => set({ clearOnClose: v as ClearMode })}
          options={[
            { value: "none", label: tr("Keep everything (stay signed in)") },
            { value: "cache", label: tr("Clear the cache") },
            { value: "cookies", label: tr("Clear cookies (sign out of sites)") },
            { value: "all", label: tr("Clear everything — a fresh browser each time") },
          ]}
        />
      </FormRow>

      <FormRow label={tr("Location")} hint={tr("What sites get when they ask for your location (they still have to ask you first).")}>
        <div className="space-y-2">
          <Segmented<LocationMode>
            ariaLabel={tr("Location")}
            value={locationMode}
            onChange={(v) => set({ locationMode: v })}
            options={[
              { value: "proxy", label: tr("Match the proxy") },
              { value: "block", label: tr("Block") },
              { value: "system", label: tr("This computer") },
            ]}
          />
          {proxyNote}
        </div>
      </FormRow>

      <FormRow label="WebRTC" hint={tr("Video-call technology that can reveal your real IP address.")}>
        <ChoiceCards<WebRtcMode>
          name="webrtc"
          value={webrtc}
          onChange={(v) => set({ webrtc: v })}
          options={[
            {
              value: "protect",
              title: tr("Protect my IP"),
              badge: tr("Recommended"),
              description: tr("WebRTC may only use the proxy, so sites can't see your real address."),
            },
            {
              value: "public_only",
              title: tr("Hide local addresses"),
              description: tr("Sites can see your public address but not your home-network address."),
            },
            {
              value: "default",
              title: tr("Browser default"),
              description: tr("No restriction. Use only for profiles without a proxy."),
            },
          ]}
        />
      </FormRow>

      <FormRow label={tr("Language")} hint={tr("The language websites see and the browser uses.")}>
        <div className="space-y-2">
          <Segmented
            ariaLabel={tr("Language")}
            value={languageMode}
            onChange={(v) => set({ languageMode: v })}
            options={[
              { value: "proxy", label: tr("Match the proxy") },
              { value: "system", label: tr("This computer") },
              { value: "custom", label: tr("Choose") },
            ]}
          />
          {languageMode === "custom" && (
            <Select aria-label={tr("Browser language")} value={language} onChange={(v) => set({ language: v })} options={LANGUAGES} />
          )}
        </div>
      </FormRow>
    </div>
  );
}
