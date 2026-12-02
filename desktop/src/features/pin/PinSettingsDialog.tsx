"use client";

import { useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { KeyRound, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { inputClass } from "@/features/dashboard/components/newProfile/fields";
import api from "@/lib/api";
import { forgetUnlock } from "@/store/pinStore";
import { useWorkspace } from "@/store/workspaceStore";

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 8);

/** Set, change or remove a profile's PIN */
export default function PinSettingsDialog({
  profile,
  onClose,
  onChanged,
}: {
  profile: { id: string; name: string; hasPin: boolean };
  onClose: () => void;
  onChanged: (hasPin: boolean) => void;
}) {
  const role = useWorkspace((s) => s.ctx?.workspace.role);
  // owners and admins can change or remove a PIN without knowing it (a forgotten PIN)
  const canReset = role === "OWNER" || role === "ADMIN";
  const [current, setCurrent] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (next: string | null) => {
    if (next !== null) {
      if (next.length < 4) return setError("Use 4 to 8 digits.");
      if (next !== again) return setError("The two PINs don't match.");
    }
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.put(`/profiles/${profile.id}/pin`, {
        pin: next,
        ...(profile.hasPin && !canReset ? { currentPin: current } : {}),
      });
      forgetUnlock(profile.id);
      toast.success(data.hasPin ? "PIN saved" : "PIN removed");
      onChanged(data.hasPin);
      onClose();
    } catch (err) {
      setError((err as AxiosError<{ message?: string }>).response?.data?.message || "Could not save the PIN.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound size={18} /> {profile.hasPin ? "Change PIN" : "Protect with a PIN"}
          </DialogTitle>
          <DialogDescription>
            Anyone opening <strong className="text-foreground">{profile.name}</strong>, exporting it or reading its cookies must enter the
            PIN first — on every computer. It stops teammates from opening it; it does not encrypt the profile.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save(pin);
          }}
        >
          {profile.hasPin && !canReset && (
            <input
              type="password"
              inputMode="numeric"
              aria-label="Current PIN"
              placeholder="Current PIN"
              value={current}
              onChange={(e) => setCurrent(digits(e.target.value))}
              className={inputClass}
            />
          )}
          <input
            autoFocus
            type="password"
            inputMode="numeric"
            aria-label="New PIN"
            placeholder="New PIN (4–8 digits)"
            value={pin}
            onChange={(e) => setPin(digits(e.target.value))}
            className={inputClass}
          />
          <input
            type="password"
            inputMode="numeric"
            aria-label="New PIN again"
            placeholder="New PIN again"
            value={again}
            onChange={(e) => setAgain(digits(e.target.value))}
            className={inputClass}
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <button type="submit" hidden />
        </form>
        <DialogFooter className="sm:justify-between">
          {profile.hasPin ? (
            <button
              type="button"
              className={`${btn.ghost} text-destructive`}
              disabled={busy || (!canReset && current.length < 4)}
              onClick={() => void save(null)}
            >
              Remove PIN
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" className={btn.ghost} onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="button" className={btn.primary} disabled={busy || pin.length < 4} onClick={() => void save(pin)}>
              {busy && <Loader2 size={15} className="animate-spin" />}
              Save PIN
            </button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
