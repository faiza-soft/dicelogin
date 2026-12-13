"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

/** A letter to one customer from the user's page. It's kept in Admin → Emails → Sent log. */
export default function DirectEmailDialog({ userId, email, onClose }: { userId: string; email: string; onClose: () => void }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("Hi {{name}},\n\n");
  const [busy, setBusy] = useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/admin/users/${userId}/email`, { method: "POST", body: { subject: subject.trim(), body: body.trim() }, noWorkspace: true });
      toast.success(`Email sent to ${email}.`);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={send} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Email {email}</DialogTitle>
            <DialogDescription>Sent from DiceLogin&apos;s address, with your email in the log. {"{{name}}"} becomes their first name. For a back-and-forth, a support ticket is better.</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Subject</span>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} className={field} autoFocus />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Email</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={8}
              maxLength={20000}
              className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
            />
          </label>
          <DialogFooter className="gap-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy || subject.trim().length < 3 || body.trim().length < 2} className="btn-primary disabled:opacity-60">
              {busy && <Loader2 size={14} className="animate-spin" />} Send
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
