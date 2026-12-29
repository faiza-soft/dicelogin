"use client";

import { useState } from "react";
import { AxiosError } from "axios";
import { KeyRound, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { inputClass } from "@/features/dashboard/components/newProfile/fields";
import api from "@/lib/api";
import { PinCancelled, rememberUnlock, usePinStore } from "@/store/pinStore";
import { tr } from "@/i18n/t";

/** Asks for a profile's PIN whenever the server says the profile is protected (mounted once, in the dashboard layout) */
export default function PinPromptDialog() {
  const prompt = usePinStore((s) => s.prompt);
  if (!prompt) return null;
  // a new prompt gets a fresh form
  return <PinForm key={prompt.profileId + prompt.name} />;
}

function PinForm() {
  const prompt = usePinStore((s) => s.prompt)!;
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = () => {
    usePinStore.setState({ prompt: null });
    prompt.reject(new PinCancelled());
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(pin)) {
      setError(tr("The PIN is 4 to 8 digits."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post(`/profiles/${prompt.profileId}/pin/verify`, { pin });
      if (data.token) rememberUnlock(prompt.profileId, data.token);
      usePinStore.setState({ prompt: null });
      prompt.resolve(data.token ?? "");
    } catch (err) {
      setError((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not check the PIN."));
      setPin("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && cancel()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound size={18} /> {tr("Enter the profile PIN")}
            </DialogTitle>
            <DialogDescription>
              {prompt.name ? (
                <>
                  <strong className="text-foreground">{prompt.name}</strong> {tr("is protected with a PIN.")}
                </>
              ) : (
                tr("This profile is protected with a PIN.")
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4">
            <input
              autoFocus
              type="password"
              inputMode="numeric"
              autoComplete="off"
              aria-label="PIN"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
              className={`${inputClass} text-center font-mono text-lg tracking-[0.4em]`}
              placeholder="••••"
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <button type="button" className={btn.ghost} onClick={cancel} disabled={busy}>
              {tr("Cancel")}
            </button>
            <button type="submit" className={btn.primary} disabled={busy || pin.length < 4}>
              {busy && <Loader2 size={15} className="animate-spin" />}
              {tr("Unlock")}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
