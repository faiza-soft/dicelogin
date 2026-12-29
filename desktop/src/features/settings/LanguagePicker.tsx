"use client";

import { useState } from "react";
import { Select } from "@/features/dashboard/components/newProfile/fields";
import { LANGS, LANG_NAMES, getLang, setLang, type Lang } from "@/i18n/lang";
import { tr } from "@/i18n/t";

/** Settings → Appearance → Language. Choosing one reloads the window in it. */
export default function LanguagePicker() {
  // the app renders only after mount (LangGate), so the saved language is readable here
  const [lang, setCurrent] = useState<Lang>(getLang);
  return (
    <Select
      aria-label={tr("Language")}
      className="w-56"
      value={lang}
      onChange={(v) => {
        setCurrent(v as Lang);
        setLang(v as Lang);
      }}
      options={LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] }))}
    />
  );
}
