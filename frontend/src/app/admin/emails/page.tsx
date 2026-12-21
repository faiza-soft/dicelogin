"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Eye, Loader2, Mail, Plus, Send } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { ErrorNote, formatDateTime } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataTable, { type Column } from "@/features/admin/ui/DataTable";
import { FilterSelect, ListToolbar } from "@/features/admin/ui/ListToolbar";
import { useUrlFilters } from "@/features/admin/ui/useUrlFilters";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { usePaged } from "@/lib/usePaged";
import { cn } from "@/lib/utils";
import { useAuth } from "@/provider/authProvider";

type Audience = { plans?: string[]; verified?: boolean; activeDays?: number };
type Kind = "news" | "service";
type Campaign = {
  id: string;
  subject: string;
  body: string;
  audience: Audience;
  kind: Kind;
  status: "draft" | "sending" | "sent" | "failed";
  total: number;
  sentCount: number;
  failedCount: number;
  createdByEmail: string;
  startedAt: string | null;
  sentAt: string | null;
  createdAt: string;
};
type LogRow = { id: string; to: string; userId: string | null; subject: string; type: string; status: string; error: string; sentBy: string; createdAt: string };

const STATUS = {
  draft: { label: "Draft", tone: "neutral" },
  sending: { label: "Sending", tone: "warning" },
  sent: { label: "Sent", tone: "success" },
  failed: { label: "Stopped", tone: "danger" },
} as const;
const KIND: Record<Kind, string> = { news: "News", service: "Account notice" };

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

/** "Business, Free · verified · active in 30 days" */
const audienceText = (a: Audience, planNames: Record<string, string>) => {
  const parts = [
    a.plans?.length ? a.plans.map((p) => planNames[p] ?? p).join(", ") : "Every customer",
    a.verified === true ? "verified" : a.verified === false ? "not verified" : "",
    a.activeDays ? `active in the last ${a.activeDays} days` : "",
  ];
  return parts.filter(Boolean).join(" · ");
};

export default function AdminEmailsPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "emails");
  const [filters, setFilters] = useUrlFilters({ tab: "emails", status: "", q: "", type: "", logStatus: "" });
  const [plans, setPlans] = useState<{ id: string; name: string }[]>([]);
  const planNames = Object.fromEntries([["free", "Free"], ...plans.map((p) => [p.id, p.name])]);

  useEffect(() => {
    if (!allowed) return;
    api<{ plans: { id: string; name: string; isPublic: boolean; ownerId: string | null }[] }>("/admin/billing/plans", { noWorkspace: true })
      // plans on sale first; old ones (kept for the people on them) after, marked
      .then((r) =>
        setPlans(
          r.plans
            .filter((p) => p.id !== "free" && !p.ownerId)
            .sort((a, b) => Number(b.isPublic) - Number(a.isPublic))
            .map((p) => ({ id: p.id, name: p.isPublic ? p.name : `${p.name} (old)` })),
        ),
      )
      .catch(() => setPlans([]));
  }, [allowed]);

  if (!allowed) return <NoAccess text="Only super admins and admins can email customers." />;

  return (
    <div className="space-y-6">
      <PageHeader title="Emails" description="Write to your customers: news goes only to people who didn't unsubscribe, account notices go to everyone." />
      <div role="tablist" className="custom-scrollbar flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
        {[
          { id: "emails", label: "Emails" },
          { id: "log", label: "Sent log" },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={filters.tab === t.id}
            onClick={() => setFilters({ tab: t.id, q: "" })}
            className={cn(
              "-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              filters.tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {filters.tab === "log" ? (
        <LogTab q={filters.q} type={filters.type} status={filters.logStatus} onChange={(p) => setFilters(p)} />
      ) : (
        <CampaignsTab q={filters.q} status={filters.status} plans={plans} planNames={planNames} onChange={(p) => setFilters(p)} />
      )}
    </div>
  );
}

// ─── Campaigns ───────────────────────────────────────────────

function CampaignsTab({
  q,
  status,
  plans,
  planNames,
  onChange,
}: {
  q: string;
  status: string;
  plans: { id: string; name: string }[];
  planNames: Record<string, string>;
  onChange: (p: { q?: string; status?: string; tab?: string }) => void;
}) {
  const list = usePaged<Campaign>("/admin/emails", { q, status });
  const [open, setOpen] = useState<Campaign | "new" | null>(null);
  const sending = list.items.some((c) => c.status === "sending");

  // while one is going out, its numbers move: look again every few seconds
  const { reload } = list;
  useEffect(() => {
    if (!sending) return;
    const t = setInterval(() => void reload(), 4000);
    return () => clearInterval(t);
  }, [sending, reload]);

  const columns: Column<Campaign>[] = [
    {
      key: "subject",
      header: "Email",
      mobile: "title",
      cell: (c) => (
        <>
          <span className="block break-words font-medium text-foreground">{c.subject}</span>
          <span className="block text-xs text-muted-foreground">
            {KIND[c.kind]} · {audienceText(c.audience, planNames)}
          </span>
        </>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (c) => (
        <span className="flex flex-wrap items-center gap-2">
          <Pill tone={STATUS[c.status].tone}>{STATUS[c.status].label}</Pill>
          {c.status !== "draft" && (
            <span className="text-xs tabular-nums text-muted-foreground">
              {c.sentCount.toLocaleString()} of {c.total.toLocaleString()}
              {c.failedCount ? ` · ${c.failedCount.toLocaleString()} failed` : ""}
            </span>
          )}
        </span>
      ),
    },
    { key: "by", header: "By", className: "text-muted-foreground", cell: (c) => c.createdByEmail },
    {
      key: "when",
      header: "When",
      className: "whitespace-nowrap text-muted-foreground",
      cell: (c) => (c.sentAt ? `Sent ${formatDateTime(c.sentAt)}` : c.startedAt ? `Started ${formatDateTime(c.startedAt)}` : `Written ${formatDateTime(c.createdAt)}`),
    },
  ];

  return (
    <div className="space-y-4">
      <ListToolbar query={q} onSearch={(v) => onChange({ q: v })} placeholder="Subject (press Enter)">
        <FilterSelect
          label="Status"
          value={status}
          onChange={(v) => onChange({ status: v })}
          options={[{ value: "", label: "All" }, ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))]}
        />
        <button type="button" onClick={() => setOpen("new")} className="btn-primary h-9">
          <Plus size={14} /> New email
        </button>
      </ListToolbar>
      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <DataTable
        rows={list.items}
        rowKey={(c) => c.id}
        columns={columns}
        loading={list.loading}
        empty={{ icon: Mail, title: "No emails yet", description: "Write one with New email. It stays a draft until you send it." }}
        actions={(c) => (
          <span className="flex gap-2">
            <button onClick={() => setOpen(c)} className="btn-secondary h-8 px-3">
              {c.status === "draft" ? "Open" : "View"}
            </button>
            {c.status !== "draft" && (
              <button onClick={() => onChange({ tab: "log", q: c.subject })} className="btn-secondary h-8 px-3">
                Log
              </button>
            )}
          </span>
        )}
        pager={list.pager}
        minWidth={860}
      />
      {open && (
        <CampaignDialog
          campaign={open === "new" ? null : open}
          plans={plans}
          onClose={() => setOpen(null)}
          onSaved={() => void list.reload()}
        />
      )}
    </div>
  );
}

function CampaignDialog({
  campaign,
  plans,
  onClose,
  onSaved,
}: {
  campaign: Campaign | null;
  plans: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const readOnly = !!campaign && campaign.status !== "draft";
  const [id, setId] = useState(campaign?.id ?? null);
  const [subject, setSubject] = useState(campaign?.subject ?? "");
  const [body, setBody] = useState(campaign?.body ?? "");
  const [kind, setKind] = useState<Kind>(campaign?.kind ?? "news");
  const [chosenPlans, setChosenPlans] = useState<string[]>(campaign?.audience.plans ?? []);
  const [verified, setVerified] = useState(campaign?.audience.verified === undefined ? "" : String(campaign.audience.verified));
  const [activeDays, setActiveDays] = useState(campaign?.audience.activeDays ? String(campaign.audience.activeDays) : "");
  const [count, setCount] = useState<number | null>(null);
  const [dailyLimit, setDailyLimit] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "save" | "test" | "send" | "delete">("");
  const [confirm, setConfirm] = useState<"send" | "delete" | null>(null);
  const [saved, setSaved] = useState(JSON.stringify({ subject, body, kind, chosenPlans, verified, activeDays }));

  const audience: Audience = {
    ...(chosenPlans.length ? { plans: chosenPlans } : {}),
    ...(verified ? { verified: verified === "true" } : {}),
    ...(activeDays ? { activeDays: Number(activeDays) } : {}),
  };
  const audienceKey = JSON.stringify({ audience, kind });
  const dirty = JSON.stringify({ subject, body, kind, chosenPlans, verified, activeDays }) !== saved;
  const ready = subject.trim().length >= 3 && body.trim().length >= 10;

  // how many would get it, a moment after the choice changes
  useEffect(() => {
    if (readOnly) return;
    const t = setTimeout(() => {
      api<{ count: number; dailyLimit: number }>("/admin/emails/audience-count", { method: "POST", body: JSON.parse(audienceKey), noWorkspace: true })
        .then((r) => {
          setCount(r.count);
          setDailyLimit(r.dailyLimit);
        })
        .catch(() => setCount(null));
    }, 300);
    return () => clearTimeout(t);
  }, [audienceKey, readOnly]);

  const save = async () => {
    const payload = { subject: subject.trim(), body: body.trim(), kind, audience };
    const res = id
      ? await api<{ campaign: Campaign }>(`/admin/emails/${id}`, { method: "PATCH", body: payload, noWorkspace: true })
      : await api<{ campaign: Campaign }>("/admin/emails", { method: "POST", body: payload, noWorkspace: true });
    setId(res.campaign.id);
    setSaved(JSON.stringify({ subject, body, kind, chosenPlans, verified, activeDays }));
    onSaved();
    return res.campaign.id;
  };

  const run = async (what: typeof busy, fn: () => Promise<void>) => {
    setBusy(what);
    try {
      await fn();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy("");
    }
  };

  const showPreview = () =>
    run("", async () => {
      const r = await api<{ html: string }>("/admin/emails/preview", { method: "POST", body: { subject, body, kind }, noWorkspace: true });
      setPreview(r.html);
    });

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
        <DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{readOnly ? campaign!.subject : id ? "Edit email" : "New email"}</DialogTitle>
            <DialogDescription>
              {readOnly
                ? `${STATUS[campaign!.status].label} · ${campaign!.sentCount.toLocaleString()} of ${campaign!.total.toLocaleString()} sent${campaign!.failedCount ? `, ${campaign!.failedCount.toLocaleString()} failed` : ""}`
                : "{{name}} becomes the customer's first name and {{email}} their email. A blank line starts a new paragraph; links work as they are."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-foreground">Subject</span>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} disabled={readOnly} className={field} placeholder="What's new in DiceLogin" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-foreground">Email</span>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={10}
                maxLength={20000}
                disabled={readOnly}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
                placeholder={"Hi {{name}},\n\n…"}
              />
            </label>

            <fieldset className="space-y-2" disabled={readOnly}>
              <legend className="text-sm font-medium text-foreground">Kind</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["news", "News or an offer", "Skips people who unsubscribed; has an unsubscribe link."],
                    ["service", "Account notice", "Goes to everyone. Only for things they must know: terms, prices, security."],
                  ] as const
                ).map(([value, label, hint]) => (
                  <label key={value} className={cn("flex cursor-pointer gap-2 rounded-md border p-3", kind === value ? "border-primary bg-primary/5" : "border-border")}>
                    <input type="radio" name="kind" checked={kind === value} onChange={() => setKind(value)} className="mt-0.5 accent-primary" />
                    <span>
                      <span className="block text-sm font-medium text-foreground">{label}</span>
                      <span className="block text-xs text-muted-foreground">{hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-3 rounded-md border border-border p-3" disabled={readOnly}>
              <legend className="px-1 text-sm font-medium text-foreground">Who gets it</legend>
              <div>
                <span className="text-xs font-medium text-muted-foreground">Plans (none ticked = every plan)</span>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-2">
                  {[{ id: "free", name: "Free" }, ...plans].map((p) => (
                    <label key={p.id} className="flex items-center gap-1.5 text-sm text-foreground">
                      <input
                        type="checkbox"
                        checked={chosenPlans.includes(p.id)}
                        onChange={(e) => setChosenPlans((c) => (e.target.checked ? [...c, p.id] : c.filter((x) => x !== p.id)))}
                        className="accent-primary"
                      />
                      {p.name}
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted-foreground">Email checked</span>
                  <select value={verified} onChange={(e) => setVerified(e.target.value)} className={field}>
                    <option value="">Anyone</option>
                    <option value="true">Verified accounts only</option>
                    <option value="false">Not verified yet</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted-foreground">Used DiceLogin</span>
                  <select value={activeDays} onChange={(e) => setActiveDays(e.target.value)} className={field}>
                    <option value="">Any time</option>
                    <option value="7">In the last 7 days</option>
                    <option value="30">In the last 30 days</option>
                    <option value="90">In the last 90 days</option>
                  </select>
                </label>
              </div>
              {!readOnly && (
                <p className="text-sm text-foreground">
                  {count === null ? "Counting…" : <><b className="tabular-nums">{count.toLocaleString()}</b> {count === 1 ? "person" : "people"} would get it.</>}
                  <span className="text-muted-foreground"> Staff and blocked accounts never do.</span>
                </p>
              )}
            </fieldset>

            {preview !== null && (
              <div className="space-y-1.5">
                <span className="text-sm font-medium text-foreground">Preview (as jane.doe@example.com would see it)</span>
                <iframe title="Email preview" srcDoc={preview} sandbox="" className="h-[420px] w-full rounded-md border border-border bg-white" />
              </div>
            )}
          </div>

          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void showPreview()} disabled={!ready} className="btn-secondary disabled:opacity-60">
                <Eye size={14} /> {preview === null ? "Preview" : "Refresh preview"}
              </button>
              {!readOnly && id && (
                <button type="button" onClick={() => setConfirm("delete")} className="btn-secondary text-destructive">
                  Delete
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {readOnly ? (
                <button type="button" onClick={onClose} className="btn-secondary">
                  Close
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!ready || !!busy}
                    onClick={() =>
                      void run("test", async () => {
                        const eid = dirty || !id ? await save() : id;
                        const r = await api<{ to: string }>(`/admin/emails/${eid}/test`, { method: "POST", noWorkspace: true });
                        toast.success(`Test sent to ${r.to}.`);
                      })
                    }
                    className="btn-secondary disabled:opacity-60"
                  >
                    {busy === "test" && <Loader2 size={14} className="animate-spin" />} Send me a test
                  </button>
                  <button
                    type="button"
                    disabled={!ready || !!busy || (!dirty && !!id)}
                    onClick={() =>
                      void run("save", async () => {
                        await save();
                        toast.success("Draft saved.");
                      })
                    }
                    className="btn-secondary disabled:opacity-60"
                  >
                    {busy === "save" && <Loader2 size={14} className="animate-spin" />} Save draft
                  </button>
                  <button type="button" disabled={!ready || !!busy || !count} onClick={() => setConfirm("send")} className="btn-primary disabled:opacity-60">
                    <Send size={14} /> Send to {count?.toLocaleString() ?? "…"}
                  </button>
                </>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirm === "send"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Send to ${count?.toLocaleString()} ${count === 1 ? "person" : "people"}?`}
        description={`It goes out in the background${dailyLimit ? `, at most ${dailyLimit.toLocaleString()} emails in 24 hours (all campaigns together) — a bigger one carries on over the next days` : ""}. It can't be stopped or changed once it starts. Send yourself a test first if you haven't.`}
        confirmLabel="Send now"
        busy={busy === "send"}
        onConfirm={() =>
          void run("send", async () => {
            const eid = dirty || !id ? await save() : id;
            const r = await api<{ campaign: Campaign }>(`/admin/emails/${eid}/send`, { method: "POST", noWorkspace: true });
            toast.success(`Sending to ${r.campaign.total.toLocaleString()} ${r.campaign.total === 1 ? "person" : "people"}.`);
            onSaved();
            onClose();
          })
        }
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Delete this draft?"
        description="It hasn't been sent, so nobody will notice."
        confirmLabel="Delete"
        busy={busy === "delete"}
        onConfirm={() =>
          void run("delete", async () => {
            await api(`/admin/emails/${id}`, { method: "DELETE", noWorkspace: true });
            toast.success("Draft deleted.");
            onSaved();
            onClose();
          })
        }
      />
    </>
  );
}

// ─── The sent log ────────────────────────────────────────────

function LogTab({ q, type, status, onChange }: { q: string; type: string; status: string; onChange: (p: { q?: string; type?: string; logStatus?: string }) => void }) {
  const list = usePaged<LogRow>("/admin/email-log", { q, type, status });
  const columns: Column<LogRow>[] = [
    {
      key: "to",
      header: "To",
      mobile: "title",
      cell: (l) =>
        l.userId ? (
          <Link href={`/admin/users/${l.userId}`} className="break-all font-medium text-foreground hover:text-primary tap">
            {l.to}
          </Link>
        ) : (
          <span className="break-all font-medium text-foreground">{l.to}</span>
        ),
    },
    { key: "subject", header: "Subject", cell: (l) => <span className="break-words text-foreground">{l.subject}</span> },
    { key: "type", header: "Kind", className: "text-muted-foreground", cell: (l) => (l.type === "direct" ? `To one person · ${l.sentBy}` : "Email to many") },
    {
      key: "status",
      header: "Result",
      cell: (l) => (
        <span title={l.error || undefined}>
          <Pill tone={l.status === "sent" ? "success" : l.status === "failed" ? "danger" : "warning"}>{l.status === "sent" ? "Sent" : l.status === "failed" ? "Failed" : "Sending"}</Pill>
          {l.error && <span className="mt-1 block max-w-[240px] truncate text-xs text-muted-foreground">{l.error}</span>}
        </span>
      ),
    },
    { key: "when", header: "When", className: "whitespace-nowrap text-muted-foreground", cell: (l) => formatDateTime(l.createdAt) },
  ];
  return (
    <div className="space-y-4">
      <ListToolbar query={q} onSearch={(v) => onChange({ q: v })} placeholder="Email address or subject (press Enter)">
        <FilterSelect
          label="Kind"
          value={type}
          onChange={(v) => onChange({ type: v })}
          options={[
            { value: "", label: "All" },
            { value: "campaign", label: "Emails to many" },
            { value: "direct", label: "To one person" },
          ]}
        />
        <FilterSelect
          label="Result"
          value={status}
          onChange={(v) => onChange({ logStatus: v })}
          options={[
            { value: "", label: "All" },
            { value: "sent", label: "Sent" },
            { value: "failed", label: "Failed" },
          ]}
        />
      </ListToolbar>
      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <DataTable
        rows={list.items}
        rowKey={(l) => l.id}
        columns={columns}
        loading={list.loading}
        empty={{ icon: Mail, title: "Nothing sent yet", description: "Emails sent from here and from a user's page show up in this log." }}
        pager={list.pager}
        minWidth={860}
      />
    </div>
  );
}
