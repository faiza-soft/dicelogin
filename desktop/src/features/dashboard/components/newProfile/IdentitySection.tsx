"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useProfileStore } from "@/store/createNewProfileStore";
import { listGroups, listTags, type ProfileGroup } from "@/services/group.service";
import TagInput from "@/features/groups/components/TagInput";
import { useWorkspace } from "@/store/workspaceStore";
import { FormRow, Select, TextInput, inputClass } from "./fields";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n/t";

const NOTES_MAX = 500;
const NONE = "__none";

export default function IdentitySection() {
  const name = useProfileStore((s) => s.name);
  const notes = useProfileStore((s) => s.notes);
  const groupId = useProfileStore((s) => s.groupId);
  const tags = useProfileStore((s) => s.tags);
  const set = useProfileStore((s) => s.set);
  const [groups, setGroups] = useState<ProfileGroup[] | null>(null);
  const [knownTags, setKnownTags] = useState<string[]>([]);
  // Manager: শুধু নিজের group — "No group" নেই
  const limited = useWorkspace((s) => s.ctx?.workspace.groupIds != null);

  useEffect(() => {
    listGroups()
      .then((r) => setGroups(r.groups))
      .catch(() => setGroups([]));
    listTags()
      .then((t) => setKnownTags(t.map((x) => x.tag)))
      .catch(() => undefined);
  }, []);

  // edit করা profile-এর group মুছে গেলে "No group" দেখানো
  const groupValue = groupId && groups?.some((g) => g.id === groupId) ? groupId : NONE;

  // Manager-এর group না থাকলে প্রথমটা বেছে রাখা
  useEffect(() => {
    if (limited && groups?.length && groupValue === NONE) set({ groupId: groups[0].id });
  }, [limited, groups, groupValue, set]);

  return (
    <div className="divide-y divide-border">
      <FormRow label={tr("Profile name")} hint={tr("Shown in your profile list.")} htmlFor="profile-name">
        <TextInput
          id="profile-name"
          value={name}
          maxLength={80}
          onChange={(e) => set({ name: e.target.value })}
          placeholder={tr("e.g. Shop — EU account")}
        />
      </FormRow>
      <FormRow label={tr("Group")} hint={tr("Keep related profiles together.")} htmlFor="profile-group">
        {groups === null ? (
          <TextInput id="profile-group" disabled value={tr("Loading groups…")} readOnly />
        ) : groups.length === 0 ? (
          <p className="pt-2 text-sm text-muted-foreground">
            {tr("No groups yet.")}{" "}
            <Link href="/dashboard/groups" className="font-medium text-primary hover:underline">
              {tr("Create one on the Groups page")}
            </Link>
            .
          </p>
        ) : (
          <Select
            id="profile-group"
            value={groupValue}
            onChange={(v) => set({ groupId: v === NONE ? null : v })}
            options={[...(limited ? [] : [{ value: NONE, label: tr("No group") }]), ...groups.map((g) => ({ value: g.id, label: g.name }))]}
          />
        )}
      </FormRow>
      <FormRow label={tr("Tags")} hint={tr("Short labels to filter by, like “ads” or “warm-up”.")}>
        <TagInput value={tags} onChange={(t) => set({ tags: t })} suggestions={knownTags} ariaLabel={tr("Profile tags")} />
      </FormRow>
      <FormRow label={tr("Notes")} hint={tr("Optional. Only visible to you.")} htmlFor="profile-notes">
        <textarea
          id="profile-notes"
          value={notes}
          rows={3}
          maxLength={NOTES_MAX}
          onChange={(e) => set({ notes: e.target.value })}
          placeholder={tr("What is this profile for?")}
          className={cn(inputClass, "h-auto resize-y py-2")}
        />
        <p className="mt-1 text-right text-xs tabular-nums text-subtle-foreground">
          {notes.length}/{NOTES_MAX}
        </p>
      </FormRow>
    </div>
  );
}
