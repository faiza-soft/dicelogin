"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Check, ChevronDown, ChevronRight, CircleCheck, CircleX, Copy, Loader2, Plus, Send, Trash2, Webhook as WebhookIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel, formatDateTime } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";

type Webhook = { id: string; url: string; events: string[]; active: boolean; failCount: number; createdBy: string; createdAt: string };
type Delivery = { id: string; event: string; status: number; ok: boolean; error: string | null; attempt: number; durationMs: number; createdAt: string };

const EVENT_LABEL: Record<string, string> = {
  "profile.created": "Profile created",
  "profile.deleted": "Profile deleted",
  "profile.opened": "Profile opened",
  "profile.closed": "Profile closed",
  "launch.failed": "Profile failed to open",
  "proxy.ip_changed": "Proxy IP changed while open",
  "snapshot.created": "Cloud backup saved",
  "invoice.paid": "Invoice paid",
};

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

export default function WebhooksPanel() {
  const [hooks, setHooks] = useState<Webhook[] | null>(null);
  const [events, setEvents] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [remove, setRemove] = useState<Webhook | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await api<{ webhooks: Webhook[]; events: string[] }>("/webhooks");
      setHooks(r.webhooks);
      setEvents(r.events);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const act = async (id: string, fn: () => Promise<void>) => {
    setBusy(id);
    try {
      await fn();
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const test = (h: Webhook) =>
    act(h.id, async () => {
      const r = await api<{ ok: boolean; delivery: Delivery | null }>(`/webhooks/${h.id}/test`, { method: "POST" });
      if (r.ok) toast.success("Test delivered");
      else toast.error(`Not delivered: ${r.delivery?.error ?? "no answer"}`);
    });

  return (
    <Panel
      title="Webhooks"
      description="DiceLogin sends a signed POST to your URL when these things happen in this team."
      actions={
        <button onClick={() => setAdding(true)} className="btn-primary">
          <Plus size={14} /> Add webhook
        </button>
      }
      bodyClassName="p-0"
    >
      {error ? (
        <div className="p-5">
          <ErrorNote message={error} onRetry={load} />
        </div>
      ) : !hooks ? (
        <Loading />
      ) : !hooks.length ? (
        <p className="p-5 text-sm text-muted-foreground">No webhooks yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {hooks.map((h) => (
            <li key={h.id} className="px-5 py-3.5 text-sm">
              <div className="flex flex-wrap items-start gap-3">
                <button onClick={() => setOpen(open === h.id ? null : h.id)} aria-expanded={open === h.id} aria-label="Show deliveries" className="mt-0.5 text-muted-foreground">
                  {open === h.id ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="break-all font-mono text-xs text-foreground">{h.url}</span>
                    {!h.active && <Pill tone="warning">{h.failCount >= 20 ? "Off — kept failing" : "Off"}</Pill>}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{h.events.map((e) => EVENT_LABEL[e] ?? e).join(" · ")}</p>
                </div>
                <div className="flex items-center gap-1">
                  <label className="mr-2 inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={h.active}
                      disabled={busy === h.id}
                      onChange={(e) => act(h.id, () => api(`/webhooks/${h.id}`, { method: "PATCH", body: { active: e.target.checked } }))}
                    />
                    On
                  </label>
                  <button onClick={() => test(h)} disabled={busy === h.id} className="btn-secondary h-8 px-2.5 text-xs">
                    {busy === h.id ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} Test
                  </button>
                  <button
                    onClick={() => setRemove(h)}
                    className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    aria-label="Delete webhook"
                    title="Delete"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              {open === h.id && <Deliveries id={h.id} />}
            </li>
          ))}
        </ul>
      )}

      {adding && <AddWebhookDialog events={events} onClose={() => setAdding(false)} onAdded={load} />}
      <ConfirmDialog
        open={!!remove}
        onOpenChange={(o) => !o && setRemove(null)}
        title="Delete this webhook?"
        description={`DiceLogin stops sending events to ${remove?.url ?? ""}.`}
        confirmLabel="Delete webhook"
        busy={busy === remove?.id}
        onConfirm={() => remove && act(remove.id, async () => {
          await api(`/webhooks/${remove.id}`, { method: "DELETE" });
          setRemove(null);
        })}
      />
    </Panel>
  );
}

function Deliveries({ id }: { id: string }) {
  const [items, setItems] = useState<Delivery[] | null>(null);
  useEffect(() => {
    api<{ deliveries: Delivery[] }>(`/webhooks/${id}/deliveries`)
      .then((r) => setItems(r.deliveries))
      .catch(() => setItems([]));
  }, [id]);
  if (!items) return <Loader2 size={14} className="my-3 ml-7 animate-spin text-muted-foreground" />;
  if (!items.length) return <p className="ml-7 mt-2 text-xs text-muted-foreground">Nothing sent yet.</p>;
  return (
    <ul className="ml-7 mt-2 space-y-1">
      {items.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center gap-2 text-xs">
          {d.ok ? <CircleCheck size={13} className="text-success" /> : <CircleX size={13} className="text-destructive" />}
          <span className="text-foreground">{d.event}</span>
          <span className="text-muted-foreground">
            {d.status ? d.status : "no answer"} · {d.durationMs} ms{d.attempt > 1 ? ` · try ${d.attempt}` : ""}
            {d.error && !d.ok ? ` · ${d.error}` : ""}
          </span>
          <span className="text-subtle-foreground">{formatDateTime(d.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}

function AddWebhookDialog({ events, onClose, onAdded }: { events: string[]; onClose: () => void; onAdded: () => void }) {
  const [url, setUrl] = useState("https://");
  const [chosen, setChosen] = useState<Set<string>>(new Set(["profile.opened", "launch.failed"]));
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const add = async () => {
    setBusy(true);
    try {
      const r = await api<{ secret: string }>("/webhooks", { method: "POST", body: { url: url.trim(), events: [...chosen] } });
      setSecret(r.secret);
      onAdded();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {secret ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <WebhookIcon size={18} /> Signing secret
              </DialogTitle>
              <DialogDescription>
                Use it to check the X-DiceLogin-Signature header of each request. It&apos;s shown only now.
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted p-2">
              <code className="min-w-0 flex-1 break-all font-mono text-xs text-foreground">{secret}</code>
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(secret);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="btn-secondary shrink-0"
              >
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
              <DialogTitle>Add webhook</DialogTitle>
              <DialogDescription>An https address on your server. Any 2xx answer counts as received; failures are tried again twice.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">URL</span>
                <input autoFocus className={`${field} font-mono`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/dicelogin" />
              </label>
              <fieldset className="grid gap-2 sm:grid-cols-2">
                <legend className="mb-1 text-sm font-medium text-foreground">Events</legend>
                {events.map((e) => (
                  <label key={e} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={chosen.has(e)}
                      onChange={(ev) => {
                        const next = new Set(chosen);
                        if (ev.target.checked) next.add(e);
                        else next.delete(e);
                        setChosen(next);
                      }}
                    />
                    {EVENT_LABEL[e] ?? e}
                  </label>
                ))}
              </fieldset>
            </div>
            <DialogFooter>
              <button onClick={onClose} className="btn-ghost" disabled={busy}>
                Cancel
              </button>
              <button onClick={add} className="btn-primary" disabled={busy || url.trim().length < 10 || !chosen.size}>
                {busy && <Loader2 size={14} className="animate-spin" />} Add webhook
              </button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
