"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { Select } from "@/features/dashboard/components/newProfile/fields";
import { bulkUpdateProfiles, type ProfileGroup } from "@/services/group.service";
import type { ProfileStatus } from "@/services/status.service";
import TagInput from "./TagInput";
import { tr, trn } from "@/i18n/t";

const KEEP = "__keep";
const NONE = "__none";

/** Profiles page → selected profiles: group ও status বদলানো, tag যোগ / বাদ */
export default function OrganizeProfilesDialog({
  ids,
  groups,
  statuses,
  tagSuggestions,
  selectedTags,
  onOpenChange,
  onDone,
}: {
  /** null হলে dialog বন্ধ */
  ids: string[] | null;
  groups: ProfileGroup[];
  statuses: ProfileStatus[];
  tagSuggestions: string[];
  /** selected profile-গুলোর এখনকার tag — "remove" suggestion */
  selectedTags: string[];
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const [group, setGroup] = useState(KEEP);
  const [status, setStatus] = useState(KEEP);
  const [addTags, setAddTags] = useState<string[]>([]);
  const [removeTags, setRemoveTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!ids) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGroup(KEEP);
    setStatus(KEEP);
    setAddTags([]);
    setRemoveTags([]);
  }, [ids]);

  const changed = group !== KEEP || status !== KEEP || addTags.length > 0 || removeTags.length > 0;
  const count = ids?.length ?? 0;

  const save = async () => {
    if (!ids || !changed) return;
    setSaving(true);
    try {
      const { updated } = await bulkUpdateProfiles(ids, {
        ...(group === KEEP ? {} : { groupId: group === NONE ? null : group }),
        ...(status === KEEP ? {} : { statusId: status === NONE ? null : status }),
        addTags,
        removeTags,
      });
      toast.success(updated === 1 ? tr("Profile updated") : tr("{updated} profiles updated", { updated }));
      onDone();
      onOpenChange(false);
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not update the profiles."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={ids !== null} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {trn(count, "Organize {n} profile", "Organize {n} profiles")}
          </DialogTitle>
          <DialogDescription>{tr("Only what you change here is applied. Everything else stays as it is.")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="organize-group" className="text-sm font-medium text-foreground">
              {tr("Group")}
            </label>
            <Select
              id="organize-group"
              value={group}
              onChange={setGroup}
              options={[
                { value: KEEP, label: tr("Keep current group") },
                { value: NONE, label: tr("No group") },
                ...groups.map((g) => ({ value: g.id, label: g.name })),
              ]}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="organize-status" className="text-sm font-medium text-foreground">
              {tr("Status")}
            </label>
            <Select
              id="organize-status"
              value={status}
              onChange={setStatus}
              options={[
                { value: KEEP, label: tr("Keep current status") },
                { value: NONE, label: tr("No status") },
                ...statuses.map((s) => ({ value: s.id, label: s.name })),
              ]}
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">{tr("Add tags")}</p>
            <TagInput value={addTags} onChange={setAddTags} suggestions={tagSuggestions} ariaLabel={tr("Tags to add")} />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">{tr("Remove tags")}</p>
            <TagInput
              value={removeTags}
              onChange={setRemoveTags}
              suggestions={selectedTags}
              placeholder={selectedTags.length ? tr("Tag to remove") : tr("These profiles have no tags")}
              ariaLabel={tr("Tags to remove")}
            />
          </div>
        </div>

        <DialogFooter>
          <button type="button" className={btn.ghost} onClick={() => onOpenChange(false)} disabled={saving}>
            {tr("Cancel")}
          </button>
          <button type="button" className={btn.primary} onClick={save} disabled={!changed || saving}>
            {saving && <Loader2 size={15} className="animate-spin" />}
            {tr("Apply")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
