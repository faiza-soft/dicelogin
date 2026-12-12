"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Info, Loader2, Send } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { checkTransfer, sendTransfer } from "@/services/transfer.service";
import { useTransfers } from "@/store/transferStore";

const fieldCls = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

type ApiError = AxiosError<{ message?: string; error?: { code?: string } }>;

/** Profiles → Transfer to another account: the other account accepts, then the profiles leave this one */
export default function SendToAccountDialog({
  profiles,
  onClose,
  onSent,
}: {
  profiles: { id: string; name: string }[] | null;
  onClose: () => void;
  onSent: () => void;
}) {
  const [email, setEmail] = useState("");
  const [withData, setWithData] = useState(true);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [busy, setBusy] = useState(false);
  /** profiles with no cloud backup yet — null while checking */
  const [noCopy, setNoCopy] = useState<string[] | null>(null);
  const refresh = useTransfers((s) => s.refresh);

  useEffect(() => {
    if (!profiles) return;
    // a fresh form each time it opens
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEmail("");
    setPassword("");
    setCode("");
    setNeedsCode(false);
    setWithData(true);
    setNoCopy(null);
    let alive = true;
    checkTransfer(profiles.map((p) => p.id))
      .then((ids) => alive && setNoCopy(ids))
      .catch(() => alive && setNoCopy([]));
    return () => {
      alive = false;
    };
  }, [profiles]);

  const noCopyNames = (noCopy ?? []).map((id) => profiles?.find((p) => p.id === id)?.name || "Untitled profile");

  const count = profiles?.length ?? 0;
  const what = count === 1 ? `“${profiles?.[0]?.name || "Untitled profile"}”` : `${count} profiles`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profiles) return;
    setBusy(true);
    try {
      const res = await sendTransfer({
        email: email.trim(),
        profileIds: profiles.map((p) => p.id),
        withData,
        password,
        code: code.trim() || undefined,
      });
      toast.success(`Sent to ${res.transfer.toEmail}. The profiles move when they accept.`);
      void refresh();
      onSent();
      onClose();
    } catch (err) {
      const e2 = err as ApiError;
      const codeName = e2.response?.data?.error?.code;
      if (codeName === "TWO_FACTOR_REQUIRED") {
        setNeedsCode(true);
        toast("Enter the code from your authenticator app.");
      } else {
        toast.error(e2.response?.data?.message || "Could not send the profiles.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!profiles} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Transfer {what} to another account</DialogTitle>
            <DialogDescription>
              The other account gets an email and accepts in DiceLogin within 7 days. Then the profiles leave this workspace —
              with their settings, proxy, accounts and cookies. Until then they can&apos;t be opened, and you can cancel.
            </DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Their DiceLogin email</span>
            <input
              type="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className={fieldCls}
            />
          </label>
          <label className="flex items-start gap-2.5 text-sm text-foreground">
            <input type="checkbox" checked={withData} onChange={(e) => setWithData(e.target.checked)} className="mt-0.5 accent-primary" />
            <span>
              Send the browser data too
              <span className="block text-xs text-muted-foreground">
                The newest cloud backup (signed-in sites, history, site storage) moves with each profile. Off: only the settings
                move, and the backups are deleted.
              </span>
            </span>
          </label>
          {withData && noCopyNames.length > 0 && (
            <div className="flex gap-2.5 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-foreground">
              <Info size={14} className="mt-0.5 shrink-0 text-warning" />
              <p>
                {count === 1 ? (
                  <>This profile has no cloud backup yet</>
                ) : (
                  <>
                    {noCopyNames.length === count ? "None of these profiles has" : `${noCopyNames.length} of these profiles have`} a cloud
                    backup yet
                    {noCopyNames.length < count && (
                      <span className="text-muted-foreground"> ({noCopyNames.slice(0, 5).join(", ")}{noCopyNames.length > 5 ? "…" : ""})</span>
                    )}
                  </>
                )}
                , so only {noCopyNames.length === 1 ? "its" : "their"} settings will move — not the signed-in sites or history. To send the
                browser data too, open and close {noCopyNames.length === 1 ? "it" : "them"} once with cloud sync on, then transfer.
              </p>
            </div>
          )}
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Your password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={fieldCls}
            />
          </label>
          {needsCode && (
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-foreground">Two-step code</span>
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
                className={`${fieldCls} w-40 font-mono`}
              />
            </label>
          )}
          <DialogFooter>
            <button type="button" onClick={onClose} className={btn.secondary}>
              Cancel
            </button>
            <button type="submit" disabled={busy || !email.trim() || !password} className={btn.primary}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
