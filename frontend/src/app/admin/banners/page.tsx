"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { ExternalLink, GalleryHorizontal, ImagePlus, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDateTime } from "@/components/common/Panel";
import MediaDialog from "@/features/admin/content/MediaDialog";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { refreshWebsite } from "@/lib/siteData";
import { useApiData } from "@/lib/useApiData";

type Placement = "home" | "pricing";
type Banner = {
  id: string;
  title: string;
  imageUrl: string;
  mobileImageUrl: string;
  alt: string;
  linkUrl: string;
  placements: Placement[];
  startsAt: string;
  endsAt: string | null;
  active: boolean;
  sortOrder: number;
  createdBy: string;
  updatedBy: string;
  updatedAt: string;
};

const PAGES: { id: Placement; label: string }[] = [
  { id: "home", label: "Home page" },
  { id: "pricing", label: "Pricing" },
];
const PAGE_LABEL: Record<Placement, string> = { home: "Home", pricing: "Pricing" };

type State = "live" | "scheduled" | "ended" | "off";
const stateOf = (b: Banner, now: number): State => {
  if (!b.active) return "off";
  if (new Date(b.startsAt).getTime() > now) return "scheduled";
  if (b.endsAt && new Date(b.endsAt).getTime() <= now) return "ended";
  return "live";
};
const STATE: Record<State, { label: string; tone: "success" | "info" | "neutral" }> = {
  live: { label: "Showing now", tone: "success" },
  scheduled: { label: "Scheduled", tone: "info" },
  ended: { label: "Ended", tone: "neutral" },
  off: { label: "Off", tone: "neutral" },
};

/** ISO time → the value a datetime-local field shows (local time, no seconds) */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

type Draft = {
  title: string;
  imageUrl: string;
  mobileImageUrl: string;
  alt: string;
  linkUrl: string;
  placements: Placement[];
  startsAt: string;
  endsAt: string;
  sortOrder: string;
  active: boolean;
};
const blank = (): Draft => ({
  title: "",
  imageUrl: "",
  mobileImageUrl: "",
  alt: "",
  linkUrl: "/signup",
  placements: ["home", "pricing"],
  startsAt: toLocalInput(new Date().toISOString()),
  endsAt: "",
  sortOrder: "0",
  active: true,
});
const draftOf = (b: Banner): Draft => ({
  title: b.title,
  imageUrl: b.imageUrl,
  mobileImageUrl: b.mobileImageUrl,
  alt: b.alt,
  linkUrl: b.linkUrl,
  placements: b.placements,
  startsAt: toLocalInput(b.startsAt),
  endsAt: toLocalInput(b.endsAt),
  sortOrder: String(b.sortOrder),
  active: b.active,
});
const bodyOf = (d: Draft) => ({
  title: d.title.trim(),
  imageUrl: d.imageUrl.trim(),
  mobileImageUrl: d.mobileImageUrl.trim(),
  alt: d.alt.trim(),
  linkUrl: d.linkUrl.trim() || "/signup",
  placements: d.placements,
  startsAt: new Date(d.startsAt).toISOString(),
  endsAt: d.endsAt ? new Date(d.endsAt).toISOString() : null,
  sortOrder: Math.max(0, Math.min(1000, Math.floor(Number(d.sortOrder) || 0))),
  active: d.active,
});

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";
const labelCls = "block text-xs font-medium text-muted-foreground";

/** A picture field: preview, pick or upload one, or paste a link / website path */
function PictureField({
  label,
  hint,
  value,
  onChange,
  optional,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  optional?: boolean;
}) {
  const [picking, setPicking] = useState(false);
  return (
    <div className="space-y-1.5">
      <span className={labelCls}>
        {label}
        {optional && <span className="font-normal text-subtle-foreground"> (optional)</span>}
      </span>
      <div className="overflow-hidden rounded-md border border-dashed border-border bg-muted/40">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- staff's picture (website path or uploaded)
          <img src={value} alt="" className="aspect-[16/9] w-full object-cover" />
        ) : (
          <div className="flex aspect-[16/9] w-full items-center justify-center text-xs text-subtle-foreground">No picture yet</div>
        )}
      </div>
      <div className="flex gap-2">
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="/images/… or https://…" aria-label={`${label} link`} className={field} />
        <button type="button" onClick={() => setPicking(true)} className="btn-secondary shrink-0">
          <ImagePlus size={14} /> Choose
        </button>
        {optional && value && (
          <button type="button" onClick={() => onChange("")} aria-label={`Remove ${label.toLowerCase()}`} className="btn-ghost shrink-0 px-2">
            <X size={14} />
          </button>
        )}
      </div>
      <p className="text-xs text-subtle-foreground">{hint}</p>
      <MediaDialog open={picking} onOpenChange={setPicking} onPick={(url) => onChange(url)} pickLabel="Use this picture" />
    </div>
  );
}

/** Add or edit a banner */
function BannerDialog({ banner, open, onClose, onSaved }: { banner: Banner | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<Draft>(() => (banner ? draftOf(banner) : blank()));
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const togglePage = (p: Placement) => set("placements", d.placements.includes(p) ? d.placements.filter((x) => x !== p) : [...d.placements, p]);
  const ready = d.title.trim().length >= 2 && !!d.imageUrl.trim() && d.alt.trim().length >= 3 && d.placements.length > 0 && !!d.startsAt;

  const save = async () => {
    if (d.endsAt && new Date(d.endsAt) <= new Date(d.startsAt)) return toast.error("The end must be after the start.");
    setBusy(true);
    try {
      await api(banner ? `/admin/banners/${banner.id}` : "/admin/banners", { method: banner ? "PATCH" : "POST", body: bodyOf(d), noWorkspace: true });
      void refreshWebsite();
      toast.success(banner ? "Banner saved." : "Banner added.");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{banner ? "Edit banner" : "New offer banner"}</DialogTitle>
          <DialogDescription>It shows on the pages you pick from the start until the end, then goes away by itself.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <label className="block space-y-1">
            <span className={labelCls}>Name (only staff see it)</span>
            <input value={d.title} onChange={(e) => set("title", e.target.value)} maxLength={120} placeholder="e.g. New Year sale — 30% off" className={field} />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <PictureField label="Picture" hint="Wide, about 1920 × 1080 (16:9). PNG, JPEG or WebP, up to 3 MB." value={d.imageUrl} onChange={(v) => set("imageUrl", v)} />
            <PictureField
              label="Picture for phones"
              hint="Taller, e.g. 1080 × 1350. Without one, phones get the wide picture."
              value={d.mobileImageUrl}
              onChange={(v) => set("mobileImageUrl", v)}
              optional
            />
          </div>

          <label className="block space-y-1">
            <span className={labelCls}>What the picture says (for screen readers and search engines)</span>
            <textarea
              value={d.alt}
              onChange={(e) => set("alt", e.target.value)}
              maxLength={300}
              rows={2}
              placeholder="e.g. New Year sale: 30% off every plan until 15 January. Start now."
              className={`${field} h-auto py-2`}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className={labelCls}>A click opens</span>
              <input value={d.linkUrl} onChange={(e) => set("linkUrl", e.target.value)} maxLength={600} placeholder="/signup" className={field} />
              <span className="block text-xs text-subtle-foreground">A page of the website (/signup, /pricing) or a full https:// link.</span>
            </label>
            <fieldset className="space-y-1">
              <legend className={labelCls}>Show on</legend>
              <div className="flex flex-wrap gap-2 pt-1">
                {PAGES.map((p) => (
                  <label key={p.id} className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm text-foreground has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                    <input type="checkbox" checked={d.placements.includes(p.id)} onChange={() => togglePage(p.id)} className="accent-[var(--color-primary)]" />
                    {p.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className={labelCls}>Starts</span>
              <input type="datetime-local" value={d.startsAt} onChange={(e) => set("startsAt", e.target.value)} className={field} />
            </label>
            <label className="block space-y-1">
              <span className={labelCls}>Ends (optional)</span>
              <input type="datetime-local" value={d.endsAt} onChange={(e) => set("endsAt", e.target.value)} className={field} />
            </label>
            <label className="block space-y-1">
              <span className={labelCls}>Order (lower shows first)</span>
              <input type="number" min={0} max={1000} value={d.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} className={field} />
            </label>
          </div>
          <p className="text-xs text-subtle-foreground">Times are in your computer&apos;s time zone. With more than one banner running on a page, the website shows the lowest order.</p>

          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={d.active} onChange={(e) => set("active", e.target.checked)} className="accent-[var(--color-primary)]" />
            On (turn it off to hide it without deleting it)
          </label>
        </div>

        <DialogFooter>
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">
            Cancel
          </button>
          <button type="button" onClick={() => void save()} disabled={busy || !ready} className="btn-primary disabled:opacity-60">
            {busy && <Loader2 size={14} className="animate-spin" />} {banner ? "Save" : "Add banner"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminBannersPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "banners");
  const { data, error, loading, reload } = useApiData<{ banners: Banner[] }>(allowed ? "/admin/banners" : null);
  const [editing, setEditing] = useState<Banner | "new" | null>(null);
  const [deleting, setDeleting] = useState<Banner | null>(null);
  const [busy, setBusy] = useState("");
  const [now] = useState(() => Date.now());

  if (!allowed) return <NoAccess text="Only super admins and admins can change the website's offer banners." />;
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Could not load the banners."} onRetry={reload} />;

  const call = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await fn();
      void refreshWebsite();
      toast.success(done);
      await reload();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    } finally {
      setBusy("");
    }
  };

  const banners = data.banners;
  // what each page shows right now: the first live one by order
  const showing = PAGES.map((p) => ({
    ...p,
    banner: banners.filter((b) => stateOf(b, now) === "live" && b.placements.includes(p.id)).sort((a, b) => a.sortOrder - b.sortOrder)[0],
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Offer banners"
        description="Pictures for sales and offers at the top of the website's home and pricing pages. Each runs from its start to its end by itself."
        actions={
          <button onClick={() => setEditing("new")} className="btn-primary">
            <Plus size={14} /> New banner
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        {showing.map((p) => (
          <div key={p.id} className="rounded-lg border border-border bg-card px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-subtle-foreground">{p.label} shows now</p>
            <p className="mt-1 truncate text-sm font-medium text-foreground">{p.banner ? p.banner.title : "No banner"}</p>
          </div>
        ))}
      </div>

      {banners.length === 0 ? (
        <div className="rounded-lg border border-border bg-card">
          <EmptyState icon={GalleryHorizontal} title="No banners yet" description="Add one for your next sale or offer, with a start and an end." />
        </div>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {banners.map((b) => {
            const state = stateOf(b, now);
            return (
              <li key={b.id} className="flex flex-col overflow-hidden rounded-lg border border-border bg-card">
                <div className="relative bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element -- staff's picture (website path or uploaded) */}
                  <img src={b.imageUrl} alt={b.alt} loading="lazy" className={`aspect-[16/9] w-full object-cover ${state === "live" ? "" : "opacity-60"}`} />
                  <span className="absolute left-3 top-3 rounded-sm bg-card shadow-sm">
                    <Pill tone={STATE[state].tone}>{STATE[state].label}</Pill>
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-medium text-foreground" title={b.title}>
                      {b.title}
                    </span>
                    {b.placements.map((p) => (
                      <Pill key={p}>{PAGE_LABEL[p]}</Pill>
                    ))}
                    {b.mobileImageUrl && <Pill>Phone picture</Pill>}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(b.startsAt)} → {b.endsAt ? formatDateTime(b.endsAt) : "no end"} · order {b.sortOrder}
                  </p>
                  <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                    <ExternalLink size={12} className="shrink-0" /> <span className="truncate">{b.linkUrl}</span>
                  </p>
                  <p className="text-xs text-subtle-foreground">Last changed by {b.updatedBy || b.createdBy || "—"}</p>
                  <div className="mt-auto flex flex-wrap gap-1 border-t border-border pt-3">
                    <button onClick={() => setEditing(b)} className="btn-ghost h-8 px-2">
                      <Pencil size={14} /> Edit
                    </button>
                    <button
                      disabled={busy === b.id}
                      onClick={() =>
                        void call(
                          b.id,
                          () => api(`/admin/banners/${b.id}`, { method: "PATCH", body: { active: !b.active }, noWorkspace: true }),
                          b.active ? "Turned off." : "Turned on.",
                        )
                      }
                      className="btn-ghost h-8 px-2"
                    >
                      {busy === b.id && <Loader2 size={14} className="animate-spin" />}
                      {b.active ? "Turn off" : "Turn on"}
                    </button>
                    <span className="flex-1" />
                    <button aria-label={`Delete ${b.title}`} onClick={() => setDeleting(b)} className="btn-ghost h-8 px-2 hover:text-destructive">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <BannerDialog
          key={editing === "new" ? "new" : editing.id}
          banner={editing === "new" ? null : editing}
          open
          onClose={() => setEditing(null)}
          onSaved={() => void reload()}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.title ?? ""}”?`}
        description="It goes away from the website. To only hide it for now, turn it off instead."
        confirmLabel="Delete banner"
        busy={!!deleting && busy === deleting.id}
        onConfirm={async () => {
          if (!deleting) return;
          const ok = await call(deleting.id, () => api(`/admin/banners/${deleting.id}`, { method: "DELETE", noWorkspace: true }), "Banner deleted.");
          if (ok) setDeleting(null);
        }}
      />
    </div>
  );
}
