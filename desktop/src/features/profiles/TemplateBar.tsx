"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { LayoutTemplate } from "lucide-react";
import { btn } from "@/components/common/buttons";
import { Select } from "@/features/dashboard/components/newProfile/fields";
import { listTemplates, type ProfileTemplate } from "@/services/template.service";
import { buildPayload, useProfileStore } from "@/store/createNewProfileStore";
import SaveTemplateDialog from "./SaveTemplateDialog";
import { tr } from "@/i18n/t";

const NONE = "__none";

/** Above the profile form: start a new profile from a template, or save the form as one */
export default function TemplateBar() {
  const editing = useProfileStore((s) => !!s.editingId);
  const applyTemplate = useProfileStore((s) => s.applyTemplate);
  const [templates, setTemplates] = useState<ProfileTemplate[]>([]);
  const [chosen, setChosen] = useState(NONE);
  const [saving, setSaving] = useState<{ settings: ReturnType<typeof buildPayload>; name: string } | null>(null);

  useEffect(() => {
    void listTemplates()
      .then(setTemplates)
      .catch(() => setTemplates([]));
  }, [saving]);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
      <LayoutTemplate size={16} className="text-muted-foreground" />
      {!editing && (
        <>
          <span className="text-sm text-foreground">{tr("Start from")}</span>
          <Select
            aria-label={tr("Template")}
            value={chosen}
            onChange={(id) => {
              setChosen(id);
              const t = templates.find((x) => x.id === id);
              if (t) {
                applyTemplate(t.settings);
                toast.success(tr("Settings from “{name}”", { name: t.name }));
              }
            }}
            className="h-8 w-64"
            options={[
              { value: NONE, label: templates.length ? tr("Choose a template…") : tr("No templates yet") },
              ...templates.map((t) => ({ value: t.id, label: t.name })),
            ]}
          />
        </>
      )}
      <button
        type="button"
        onClick={() => {
          const s = useProfileStore.getState();
          setSaving({ settings: buildPayload(s), name: s.name });
        }}
        className={`${btn.ghost} ml-auto h-8`}
      >
        {tr("Save these settings as a template")}
      </button>
      <SaveTemplateDialog source={saving} onClose={() => setSaving(null)} />
    </div>
  );
}
