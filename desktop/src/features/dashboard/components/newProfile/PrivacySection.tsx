"use client";

import { useProfileStore, type ClearMode, type LocationMode, type TimezoneMode, type WebRtcMode } from "@/store/createNewProfileStore";
import { ChoiceCards, FormRow, Segmented, Select } from "./fields";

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
    <p className="text-xs text-muted-foreground">No proxy on this profile — “Match the proxy” uses this computer’s own values.</p>
  );

  return (
    <div className="divide-y divide-border">
      <FormRow
        label="Time zone"
        hint="Sites compare it with your IP address. Matching the proxy looks up where the proxy is each time the profile opens."
      >
        <div className="space-y-2">
          <Segmented<TimezoneMode>
            ariaLabel="Time zone"
            value={timezoneMode}
            onChange={(v) => set({ timezoneMode: v })}
            options={[
              { value: "proxy", label: "Match the proxy" },
              { value: "system", label: "This computer" },
              { value: "custom", label: "Choose" },
            ]}
          />
          {timezoneMode === "custom" && (
            <Select aria-label="Time zone" value={timezone} onChange={(v) => set({ timezone: v })} options={TIME_ZONES} />
          )}
          {firefox && timezoneMode !== "system" && (
            <p className="text-xs text-warning">DiceFox (Firefox) can’t change its time zone — it always uses this computer’s. Use DiceCore for this.</p>
          )}
        </div>
      </FormRow>

      <FormRow
        label="Cloud sync"
        hint="Save sign-ins and site data (encrypted) when the profile closes, so it opens signed in on any of your team’s computers."
      >
        <Segmented<"on" | "off">
          ariaLabel="Cloud sync"
          value={cloudSync ? "on" : "off"}
          onChange={(v) => set({ cloudSync: v === "on" })}
          options={[
            { value: "on", label: "On" },
            { value: "off", label: "Only on this computer" },
          ]}
        />
        {cloudSync && (clearOnClose === "cookies" || clearOnClose === "all") && (
          <p className="mt-2 text-xs text-muted-foreground">This profile clears its cookies when it closes, so there is nothing to sync.</p>
        )}
      </FormRow>

      <FormRow
        label="When closed"
        hint="Clear data from this computer every time the profile closes. Imported cookies are added again next time."
      >
        <Select
          aria-label="When closed"
          value={clearOnClose}
          onChange={(v) => set({ clearOnClose: v as ClearMode })}
          options={[
            { value: "none", label: "Keep everything (stay signed in)" },
            { value: "cache", label: "Clear the cache" },
            { value: "cookies", label: "Clear cookies (sign out of sites)" },
            { value: "all", label: "Clear everything — a fresh browser each time" },
          ]}
        />
      </FormRow>

      <FormRow label="Location" hint="What sites get when they ask for your location (they still have to ask you first).">
        <div className="space-y-2">
          <Segmented<LocationMode>
            ariaLabel="Location"
            value={locationMode}
            onChange={(v) => set({ locationMode: v })}
            options={[
              { value: "proxy", label: "Match the proxy" },
              { value: "block", label: "Block" },
              { value: "system", label: "This computer" },
            ]}
          />
          {proxyNote}
        </div>
      </FormRow>

      <FormRow label="WebRTC" hint="Video-call technology that can reveal your real IP address.">
        <ChoiceCards<WebRtcMode>
          name="webrtc"
          value={webrtc}
          onChange={(v) => set({ webrtc: v })}
          options={[
            {
              value: "protect",
              title: "Protect my IP",
              badge: "Recommended",
              description: "WebRTC may only use the proxy, so sites can't see your real address.",
            },
            {
              value: "public_only",
              title: "Hide local addresses",
              description: "Sites can see your public address but not your home-network address.",
            },
            {
              value: "default",
              title: "Browser default",
              description: "No restriction. Use only for profiles without a proxy.",
            },
          ]}
        />
      </FormRow>

      <FormRow label="Language" hint="The language websites see and the browser uses.">
        <div className="space-y-2">
          <Segmented
            ariaLabel="Language"
            value={languageMode}
            onChange={(v) => set({ languageMode: v })}
            options={[
              { value: "proxy", label: "Match the proxy" },
              { value: "system", label: "This computer" },
              { value: "custom", label: "Choose" },
            ]}
          />
          {languageMode === "custom" && (
            <Select aria-label="Browser language" value={language} onChange={(v) => set({ language: v })} options={LANGUAGES} />
          )}
        </div>
      </FormRow>
    </div>
  );
}
