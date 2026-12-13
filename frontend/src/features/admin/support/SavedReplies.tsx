"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { ChevronDown, Loader2, MessageSquareText, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/provider/authProvider";
import { useApiData } from "@/lib/useApiData";

// Saved replies for tickets: pick one to put it in the reply box, with {{name}}, {{email}} and {{number}} filled in.

export type SavedReply = { id: string; title: string; body: string; shared: boolean; createdById: string; createdByEmail: string };

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";
const area = "w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40";

/** "jane.doe@x.com" → "Jane" — a friendly first name from the email, or "there" */
export const nameFromEmail = (email: string) => {
  const first = email.split("@")[0]?.split(/[._+-]/)[0] ?? "";
  return /^[a-z]{2,}$/i.test(first) ? first[0].toUpperCase() + first.slice(1).toLowerCase() : "there";
};

export const fillReply = (body: string, vars: { email: string; number: number }) =>
  body
    .replace(/\{\{\s*name\s*\}\}/gi, nameFromEmail(vars.email))
    .replace(/\{\{\s*email\s*\}\}/gi, vars.email)
    .replace(/\{\{\s*number\s*\}\}/gi, `#${vars.number}`);

const useReplies = () => {
  const { data, error, reload } = useApiData<{ replies: SavedReply[] }>("/admin/tickets/saved-replies");
  return { replies: data?.replies ?? (error ? [] : null), load: reload };
};

/** The "Saved replies" menu next to the reply button */
export function SavedRepliesMenu({ draft, onInsert }: { draft: string; onInsert: (body: string) => void }) {
  const { replies, load } = useReplies();
  const [editing, setEditing] = useState<SavedReply | "new" | null>(null);
  const [managing, setManaging] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="btn-secondary">
            <MessageSquareText size={14} /> Saved replies <ChevronDown size={14} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 w-72 overflow-y-auto">
          {replies === null ? (
            <DropdownMenuLabel className="text-muted-foreground">Loading…</DropdownMenuLabel>
          ) : replies.length === 0 ? (
            <DropdownMenuLabel className="font-normal text-muted-foreground">No saved replies yet.</DropdownMenuLabel>
          ) : (
            replies.map((r) => (
              <DropdownMenuItem key={r.id} onSelect={() => onInsert(r.body)} className="flex-col items-start gap-0.5">
                <span className="font-medium">{r.title}</span>
                <span className="line-clamp-1 text-xs text-muted-foreground">{r.body}</span>
              </DropdownMenuItem>
            ))
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setEditing("new")}>
            <Plus size={14} /> {draft.trim().length >= 2 ? "Save what I wrote as a reply" : "New saved reply"}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setManaging(true)}>
            <Pencil size={14} /> Change saved replies
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {editing && (
        <ReplyDialog
          reply={editing === "new" ? { title: "", body: draft.trim(), shared: true } : editing}
          id={editing === "new" ? null : editing.id}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
      {managing && (
        <ManageDialog
          replies={replies ?? []}
          onClose={() => setManaging(false)}
          onEdit={(r) => {
            setManaging(false);
            setEditing(r);
          }}
          onChanged={() => void load()}
        />
      )}
    </>
  );
}

function ReplyDialog({ reply, id, onClose, onSaved }: { reply: { title: string; body: string; shared: boolean }; id: string | null; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(reply.title);
  const [body, setBody] = useState(reply.body);
  const [shared, setShared] = useState(reply.shared);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    // the dialog sits inside the ticket's reply form in React's tree: don't let this submit send a reply too
    e.stopPropagation();
    setBusy(true);
    try {
      await api(id ? `/admin/tickets/saved-replies/${id}` : "/admin/tickets/saved-replies", {
        method: id ? "PATCH" : "POST",
        body: { title: title.trim(), body: body.trim(), shared },
        noWorkspace: true,
      });
      toast.success(id ? "Saved reply changed." : "Reply saved.");
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{id ? "Change saved reply" : "New saved reply"}</DialogTitle>
            <DialogDescription>
              {"{{name}}"} becomes the customer&apos;s first name, {"{{email}}"} their email and {"{{number}}"} the ticket number.
            </DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Name</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="e.g. Password reset" className={field} autoFocus />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Reply</span>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={7} maxLength={10000} className={area} />
          </label>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="accent-primary" />
            Everyone on the support team can use it
          </label>
          <DialogFooter className="gap-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy || title.trim().length < 2 || body.trim().length < 2} className="btn-primary disabled:opacity-60">
              {busy && <Loader2 size={14} className="animate-spin" />} Save
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ManageDialog({ replies, onClose, onEdit, onChanged }: { replies: SavedReply[]; onClose: () => void; onEdit: (r: SavedReply) => void; onChanged: () => void }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);
  const mayChange = (r: SavedReply) => r.createdById === user?.id || user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";

  const remove = async (r: SavedReply) => {
    setBusy(r.id);
    try {
      await api(`/admin/tickets/saved-replies/${r.id}`, { method: "DELETE", noWorkspace: true });
      toast.success("Saved reply deleted.");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
      setSure(null);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Saved replies</DialogTitle>
          <DialogDescription>Shared replies can be changed by the person who wrote them, or by an admin.</DialogDescription>
        </DialogHeader>
        {replies.length === 0 ? (
          <p className="text-sm text-muted-foreground">No saved replies yet.</p>
        ) : (
          <ul className="max-h-96 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {replies.map((r) => (
              <li key={r.id} className="flex items-start gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{r.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.shared ? "Shared" : "Only you"} · {r.createdByEmail}
                  </p>
                </div>
                {mayChange(r) &&
                  (sure === r.id ? (
                    <button type="button" disabled={busy === r.id} onClick={() => void remove(r)} className="text-xs font-medium text-destructive hover:underline">
                      {busy === r.id ? "Deleting…" : "Delete it?"}
                    </button>
                  ) : (
                    <div className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => onEdit(r)} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Change ${r.title}`}>
                        <Pencil size={14} />
                      </button>
                      <button type="button" onClick={() => setSure(r.id)} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label={`Delete ${r.title}`}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <button type="button" onClick={onClose} className="btn-secondary">
            Close
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
