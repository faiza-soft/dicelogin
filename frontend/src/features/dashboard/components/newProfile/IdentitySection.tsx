"use client";

import { useProfileStore } from "@/store/createNewProfileStore";
import { FormRow, TextInput, inputClass } from "./fields";
import { cn } from "@/lib/utils";

const NOTES_MAX = 500;

export default function IdentitySection() {
  const name = useProfileStore((s) => s.name);
  const notes = useProfileStore((s) => s.notes);
  const set = useProfileStore((s) => s.set);

  return (
    <div className="divide-y divide-border">
      <FormRow label="Profile name" hint="Shown in your profile list." htmlFor="profile-name">
        <TextInput
          id="profile-name"
          value={name}
          maxLength={80}
          onChange={(e) => set({ name: e.target.value })}
          placeholder="e.g. Shop — EU account"
        />
      </FormRow>
      <FormRow label="Notes" hint="Optional. Only visible to you." htmlFor="profile-notes">
        <textarea
          id="profile-notes"
          value={notes}
          rows={3}
          maxLength={NOTES_MAX}
          onChange={(e) => set({ notes: e.target.value })}
          placeholder="What is this profile for?"
          className={cn(inputClass, "h-auto resize-y py-2")}
        />
        <p className="mt-1 text-right text-xs tabular-nums text-subtle-foreground">
          {notes.length}/{NOTES_MAX}
        </p>
      </FormRow>
    </div>
  );
}
