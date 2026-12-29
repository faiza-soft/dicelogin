"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Check, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { TextInput } from "@/features/dashboard/components/newProfile/fields";
import { cn } from "@/lib/utils";
import {
  GROUP_COLORS,
  GROUP_DOT,
  createGroup,
  updateGroup,
  type GroupColor,
  type ProfileGroup,
} from "@/services/group.service";
import { tr } from "@/i18n/t";

/** Group তৈরি / নাম ও রং বদলানো */
export default function GroupFormDialog({
  open,
  group,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  group: ProfileGroup | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (group: ProfileGroup) => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<GroupColor>("blue");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(group?.name ?? "");
    setColor(group?.color ?? "blue");
  }, [open, group]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const input = { name: name.trim(), color, remark: group?.remark ?? "" };
      const saved = group
        ? { ...group, ...(await updateGroup(group.id, input)) }
        : await createGroup(input);
      toast.success(group ? tr("Group updated") : tr("Group created"));
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not save the group."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{group ? tr("Edit group") : tr("New group")}</DialogTitle>
          <DialogDescription>{tr("Groups keep related profiles together, like one per client or shop.")}</DialogDescription>
        </DialogHeader>

        <form id="group-form" onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="group-name" className="text-sm font-medium text-foreground">
              {tr("Name")}
            </label>
            <TextInput
              id="group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tr("e.g. Shop — EU")}
              maxLength={60}
              autoFocus
              required
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">{tr("Colour")}</p>
            <div role="radiogroup" aria-label={tr("Group colour")} className="flex flex-wrap gap-2">
              {GROUP_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  onClick={() => setColor(c)}
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full ring-offset-2 ring-offset-card transition-shadow",
                    GROUP_DOT[c],
                    color === c ? "ring-2 ring-foreground/50" : "hover:ring-2 hover:ring-border",
                  )}
                >
                  {color === c && <Check size={14} className="text-white" />}
                </button>
              ))}
            </div>
          </div>
        </form>

        <DialogFooter>
          <button type="button" className={btn.ghost} onClick={() => onOpenChange(false)} disabled={saving}>
            {tr("Cancel")}
          </button>
          <button type="submit" form="group-form" className={btn.primary} disabled={!name.trim() || saving}>
            {saving && <Loader2 size={15} className="animate-spin" />}
            {group ? tr("Save changes") : tr("Create group")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
