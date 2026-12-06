"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Check, Copy, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

/** Change the email a customer signs in with */
export function ChangeEmailDialog({ userId, email, onClose, onSaved }: { userId: string; email: string; onClose: () => void; onSaved: () => void }) {
  const [value, setValue] = useState(email);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/admin/users/${userId}/email`, { method: "PUT", body: { email: value.trim() }, noWorkspace: true });
      toast.success("Email changed. They're signed out everywhere.");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Change sign-in email</DialogTitle>
            <DialogDescription>
              Only after you&apos;ve confirmed it&apos;s really the account owner. They&apos;re signed out everywhere and the old address gets a notice.
            </DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">New email</span>
            <input type="email" required value={value} onChange={(e) => setValue(e.target.value)} className={field} autoFocus />
          </label>
          <DialogFooter>
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy || value.trim().toLowerCase() === email.toLowerCase()} className="btn-primary">
              {busy && <Loader2 size={14} className="animate-spin" />} Change email
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Delete a customer account for good — the admin types the email to confirm */
export function DeleteUserDialog({ userId, email, onClose, onDeleted }: { userId: string; email: string; onClose: () => void; onDeleted: () => void }) {
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const matches = confirm.trim().toLowerCase() === email.toLowerCase();

  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/admin/users/${userId}`, { method: "DELETE", body: { confirm: confirm.trim() }, noWorkspace: true });
      toast.success(`${email} was deleted.`);
      onDeleted();
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={remove} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Delete {email}?</DialogTitle>
            <DialogDescription>
              The account and everything in its workspace are deleted for good: profiles, cookies, proxies, groups, team, invoices, tickets, API keys and
              automations. Their membership in other teams ends. This can&apos;t be undone — to only stop them signing in, suspend the account instead.
            </DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Type {email} to confirm</span>
            <input value={confirm} onChange={(e) => setConfirm(e.target.value)} className={field} autoComplete="off" />
          </label>
          <DialogFooter>
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy || !matches} className="btn-secondary text-destructive disabled:opacity-60">
              {busy && <Loader2 size={14} className="animate-spin" />} Delete for good
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Make a customer account; without a password, a temporary one is shown once */
export function CreateUserDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ id: string; email: string; temporaryPassword: string | null } | null>(null);
  const [copied, setCopied] = useState(false);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ user: { id: string; email: string }; temporaryPassword: string | null }>("/admin/users", {
        method: "POST",
        body: { email: email.trim(), password },
        noWorkspace: true,
      });
      if (res.temporaryPassword) setMade({ ...res.user, temporaryPassword: res.temporaryPassword });
      else {
        toast.success(`${res.user.email} was created.`);
        onCreated(res.user.id);
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (made) {
    return (
      <Dialog open onOpenChange={(o) => !o && onCreated(made.id)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{made.email} was created</DialogTitle>
            <DialogDescription>Send them this temporary password safely. It&apos;s shown only now — ask them to change it after signing in.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2">
            <code className="flex-1 font-mono text-base text-foreground">{made.temporaryPassword}</code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(made.temporaryPassword ?? "");
                setCopied(true);
              }}
              className="btn-secondary h-8"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => onCreated(made.id)} className="btn-primary">
              Done
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={create} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Add a customer</DialogTitle>
            <DialogDescription>The account is ready to use at once — no sign-up email is sent.</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Email</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} autoFocus />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Password (optional)</span>
            <input
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Empty = make a temporary one"
              className={field}
              autoComplete="new-password"
            />
          </label>
          <DialogFooter>
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary">
              {busy && <Loader2 size={14} className="animate-spin" />} Add customer
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
