"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Check, Copy, KeyRound, Loader2, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { ErrorNote, Loading, Panel, formatDateTime } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";

type ApiKey = {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdBy: string;
  lastUsedAt: string | null;
  lastUsedIp: string | null;
  expiresAt: string | null;
  createdAt: string;
};

const SCOPE_LABEL: Record<string, { label: string; hint: string }> = {
  "profiles:read": { label: "Read profiles", hint: "List profiles, read settings, cookies and activity" },
  "profiles:write": { label: "Change profiles", hint: "Create, edit, duplicate and delete profiles and templates" },
  "proxies:read": { label: "Read proxies", hint: "List saved proxies, check a proxy" },
  "proxies:write": { label: "Change proxies", hint: "Add, edit, import, check and delete saved proxies" },
  "groups:read": { label: "Read groups", hint: "List groups" },
  "groups:write": { label: "Change groups", hint: "Create, rename and delete groups" },
  launch: { label: "Open profiles", hint: "Open and close profiles on your computers (remote control)" },
  webhooks: { label: "Webhooks", hint: "Add, change and delete webhooks" },
};

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

export default function ApiKeysPanel() {
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [scopes, setScopes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [revoke, setRevoke] = useState<ApiKey | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await api<{ keys: ApiKey[]; scopes: string[] }>("/api-keys");
      setKeys(r.keys);
      setScopes(r.scopes);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const doRevoke = async () => {
    if (!revoke) return;
    setBusy(true);
    try {
      await api(`/api-keys/${revoke.id}`, { method: "DELETE" });
      toast.success("API key deleted");
      setRevoke(null);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="API keys"
      description="For your own programs and servers. A key works in this team as its owner, only with the permissions you give it."
      actions={
        <button onClick={() => setCreating(true)} className="btn-primary">
          <Plus size={14} /> New key
        </button>
      }
      bodyClassName="p-0"
    >
      {error ? (
        <div className="p-5">
          <ErrorNote message={error} onRetry={load} />
        </div>
      ) : !keys ? (
        <Loading />
      ) : !keys.length ? (
        <p className="p-5 text-sm text-muted-foreground">No API keys yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {keys.map((k) => (
            <li key={k.id} className="flex flex-wrap items-start gap-3 px-5 py-3.5 text-sm">
              <KeyRound size={15} className="mt-0.5 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">
                  {k.name} <span className="ml-1 font-mono text-xs text-muted-foreground">{k.prefix}…</span>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{k.scopes.map((s) => SCOPE_LABEL[s]?.label ?? s).join(" · ")}</p>
                <p className="mt-0.5 text-xs text-subtle-foreground">
                  Created {formatDateTime(k.createdAt)}
                  {k.createdBy ? ` by ${k.createdBy}` : ""} ·{" "}
                  {k.lastUsedAt ? `last used ${formatDateTime(k.lastUsedAt)}${k.lastUsedIp ? ` from ${k.lastUsedIp}` : ""}` : "never used"}
                  {k.expiresAt ? ` · expires ${formatDateTime(k.expiresAt)}` : ""}
                </p>
              </div>
              <button
                onClick={() => setRevoke(k)}
                className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                aria-label={`Delete key ${k.name}`}
                title="Delete"
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {creating && <CreateKeyDialog scopes={scopes} onClose={() => setCreating(false)} onCreated={load} />}
      <ConfirmDialog
        open={!!revoke}
        onOpenChange={(o) => !o && setRevoke(null)}
        title={`Delete "${revoke?.name}"?`}
        description="Programs using this key stop working at once. This can't be undone."
        confirmLabel="Delete key"
        busy={busy}
        onConfirm={doRevoke}
      />
    </Panel>
  );
}

function CreateKeyDialog({ scopes, onClose, onCreated }: { scopes: string[]; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [chosen, setChosen] = useState<Set<string>>(new Set(["profiles:read"]));
  const [expires, setExpires] = useState("");
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const create = async () => {
    setBusy(true);
    try {
      const r = await api<{ key: string }>("/api-keys", {
        method: "POST",
        body: { name: name.trim(), scopes: [...chosen], expiresInDays: expires ? Number(expires) : null },
      });
      setKey(r.key);
      onCreated();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!key) return;
    await navigator.clipboard.writeText(key);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {key ? (
          <>
            <DialogHeader>
              <DialogTitle>Copy your API key</DialogTitle>
              <DialogDescription>This is the only time it&apos;s shown. Keep it somewhere safe — anyone with it can use your account within its permissions.</DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted p-2">
              <code className="min-w-0 flex-1 break-all font-mono text-xs text-foreground">{key}</code>
              <button onClick={copy} className="btn-secondary shrink-0">
                {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <DialogFooter>
              <button onClick={onClose} className="btn-primary">
                Done
              </button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>New API key</DialogTitle>
              <DialogDescription>Give it only the permissions your program needs.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Name</span>
                <input autoFocus className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Order bot" maxLength={60} />
              </label>
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium text-foreground">Permissions</legend>
                {scopes.map((s) => (
                  <label key={s} className="flex cursor-pointer items-start gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 accent-primary"
                      checked={chosen.has(s)}
                      onChange={(e) => {
                        const next = new Set(chosen);
                        if (e.target.checked) next.add(s);
                        else next.delete(s);
                        setChosen(next);
                      }}
                    />
                    <span>
                      <span className="text-foreground">{SCOPE_LABEL[s]?.label ?? s}</span>
                      <span className="block text-xs text-muted-foreground">{SCOPE_LABEL[s]?.hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Expires</span>
                <select className={field} value={expires} onChange={(e) => setExpires(e.target.value)}>
                  <option value="">Never</option>
                  <option value="30">In 30 days</option>
                  <option value="90">In 90 days</option>
                  <option value="365">In a year</option>
                </select>
              </label>
            </div>
            <DialogFooter>
              <button onClick={onClose} className="btn-ghost" disabled={busy}>
                Cancel
              </button>
              <button onClick={create} className="btn-primary" disabled={busy || !name.trim() || !chosen.size}>
                {busy && <Loader2 size={14} className="animate-spin" />} Create key
              </button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
