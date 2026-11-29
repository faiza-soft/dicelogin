"use client";

import { useProfileStore, type WebRtcMode } from "@/store/createNewProfileStore";
import { ChoiceCards, FormRow, Segmented, Select } from "./fields";

// এখানে শুধু সেই setting যা browser launch-এ সত্যিই প্রয়োগ হয় (backend browser.service)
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

export default function PrivacySection() {
  const webrtc = useProfileStore((s) => s.webrtc);
  const languageMode = useProfileStore((s) => s.languageMode);
  const language = useProfileStore((s) => s.language);
  const set = useProfileStore((s) => s.set);

  return (
    <div className="divide-y divide-border">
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
              { value: "system", label: "Same as this computer" },
              { value: "custom", label: "Choose" },
            ]}
          />
          {languageMode === "custom" && (
            <Select aria-label="Browser language" value={language} onChange={(v) => set({ language: v })} options={LANGUAGES} className="max-w-72" />
          )}
        </div>
      </FormRow>
    </div>
  );
}
