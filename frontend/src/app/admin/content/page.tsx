"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ExternalLink, FileText, Plus, RotateCcw } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { ErrorNote, Loading, formatDateTime } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import { cn } from "@/lib/utils";
import {
  KINDS,
  STATUS,
  isKind,
  pathFor,
  type BuiltIn,
  type Kind,
  type Page,
} from "@/features/admin/content/types";
import { useBuiltIns } from "@/features/admin/content/useBuiltIns";
import {
  SortableRows,
  SortableTr,
} from "@/features/admin/content/SortableRows";
import { arrayMove } from "@dnd-kit/sortable";
import { applyOrder } from "@/lib/contentOrder";

type Row = { slug: string; title: string; page?: Page; file?: BuiltIn };

/** Shown on the website: built-in files, published pages, and drafts of a built-in (the file shows) */
const isLive = (r: Row) =>
  !r.page ||
  r.page.status === "published" ||
  (r.page.status === "draft" && !!r.file);

function ContentList() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "content");
  const router = useRouter();
  const params = useSearchParams();
  const kind: Kind = isKind(params.get("kind"))
    ? (params.get("kind") as Kind)
    : "blog";
  const { data, error, loading, reload } = useApiData<{ pages: Page[] }>(
    allowed ? `/admin/content?kind=${kind}` : null,
  );
  const files = useBuiltIns();
  const [remove, setRemove] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const blog = kind === "blog";
  const order = useApiData<{ slugs: string[] }>(
    allowed && blog ? "/admin/content/order/blog" : null,
  );
  // the order just dragged, shown at once while it's saved
  const [moved, setMoved] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const savedOrder = useMemo(() => order.data?.slugs ?? [], [order.data]);

  const rows = useMemo<Row[]>(() => {
    const map = new Map<string, Row>();
    for (const f of files?.[kind] ?? [])
      map.set(f.slug, { slug: f.slug, title: f.title, file: f });
    for (const p of data?.pages ?? [])
      map.set(p.slug, {
        ...map.get(p.slug),
        slug: p.slug,
        title: p.title,
        page: p,
      });
    const all = [...map.values()];
    if (!blog) return all.sort((a, b) => a.title.localeCompare(b.title));
    // the blog in website order, then the posts not on the website
    const live = all.filter(isLive).map((r) => ({
      ...r,
      date:
        r.page?.status === "published"
          ? r.page.date
          : (r.file?.date ?? r.page?.date),
    }));
    return [
      ...applyOrder(live, moved ?? savedOrder),
      ...all
        .filter((r) => !isLive(r))
        .sort((a, b) => a.title.localeCompare(b.title)),
    ];
  }, [data, files, kind, blog, moved, savedOrder]);
  const liveRows = rows.filter(isLive);
  const sortable = blog && liveRows.length > 1 && !!order.data;

  /** Save the blog order; [] = back to newest first */
  const saveOrder = async (slugs: string[], message: string) => {
    setMoved(slugs.length ? slugs : null);
    setSaving(true);
    try {
      await api("/admin/content/order/blog", {
        method: "PUT",
        body: { slugs },
        noWorkspace: true,
      });
      await order.reload();
      toast.success(message);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setMoved(null);
      setSaving(false);
    }
  };
  const move = (from: number, to: number) =>
    void saveOrder(
      arrayMove(liveRows, from, to).map((r) => r.slug),
      "Order saved. The blog shows it within a minute.",
    );

  if (!allowed) return <NoAccess />;
  const meta = KINDS.find((k) => k.id === kind)!;

  const hideBuiltIn = async (row: Row) => {
    const f = row.file!;
    setBusy(true);
    try {
      await api("/admin/content", {
        method: "POST",
        noWorkspace: true,
        body: {
          kind,
          slug: f.slug,
          title: f.title,
          description: f.description,
          body: f.body,
          section: f.section ?? "",
          cover: f.cover ?? "",
          order: f.order,
          date: f.date ?? "",
          status: "hidden",
        },
      });
      toast.success("Hidden. It leaves the website within a minute.");
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!remove?.page) return;
    setBusy(true);
    try {
      await api(`/admin/content/${remove.page.id}`, {
        method: "DELETE",
        noWorkspace: true,
      });
      toast.success(
        remove.file
          ? "Deleted. The built-in version is shown again."
          : "Deleted.",
      );
      setRemove(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Content"
        description="Blog posts, docs, release notes and legal pages. Changes show on the website within a minute — no redeploy."
        actions={
          <>
            {blog && savedOrder.length > 0 && (
              <button
                onClick={() => void saveOrder([], "Back to newest first.")}
                disabled={saving}
                className="btn-ghost text-muted-foreground"
                title="Forget the order you set and show the newest posts first"
              >
                <RotateCcw size={14} /> Newest first
              </button>
            )}
            <Link
              href={`/admin/content/edit?kind=${kind}`}
              className="btn-primary"
            >
              <Plus size={14} /> New {meta.one}
            </Link>
          </>
        }
      />

      <div
        role="tablist"
        className="flex flex-wrap gap-1 border-b border-border"
      >
        {KINDS.map((k) => (
          <button
            key={k.id}
            role="tab"
            aria-selected={k.id === kind}
            onClick={() => router.replace(`/admin/content?kind=${k.id}`)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              k.id === kind
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {k.label}
          </button>
        ))}
      </div>

      {error && <ErrorNote message={error} onRetry={reload} />}

      {sortable && (
        <p className="-mt-2 text-xs text-muted-foreground">
          Drag the posts by <span className="font-medium">⋮⋮</span> into the
          order the blog shows them — it&apos;s saved at once. New posts go on
          top.
        </p>
      )}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {(loading && !data) || !files ? (
          <Loading />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={`No ${meta.label.toLowerCase()} yet`}
            description={`Write the first ${meta.one}.`}
          />
        ) : (
          <SortableRows
            ids={sortable ? liveRows.map((r) => r.slug) : []}
            onMove={move}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-muted text-xs text-muted-foreground">
                  <tr>
                    {sortable && <th className="w-10" aria-label="Order" />}
                    <th className="px-4 py-2.5 font-medium">Title</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Source</th>
                    <th className="px-4 py-2.5 font-medium">Last change</th>
                    <th className="px-4 py-2.5 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const cells = (r: Row) => {
                      const status = r.page
                        ? STATUS[r.page.status]
                        : STATUS.published;
                      const editHref = r.page
                        ? `/admin/content/edit?kind=${kind}&id=${r.page.id}`
                        : `/admin/content/edit?kind=${kind}&from=${r.slug}`;
                      const live =
                        !r.page ||
                        r.page.status === "published" ||
                        (r.page.status === "draft" && r.file);
                      return (
                        <>
                          <td className="px-4 py-3">
                            <Link
                              href={editHref}
                              className="font-medium text-foreground hover:text-primary tap"
                            >
                              {r.title}
                            </Link>
                            <span className="mt-0.5 flex items-center gap-1 font-mono text-xs text-muted-foreground">
                              {pathFor(kind, r.slug)}
                              {live && (
                                <a
                                  href={pathFor(kind, r.slug)}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label="Open on the website"
                                  className="tap hover:text-foreground"
                                >
                                  <ExternalLink size={12} />
                                </a>
                              )}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Pill tone={status.tone}>{status.label}</Pill>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {r.page && r.file
                              ? "Edited built-in"
                              : r.page
                                ? "Written here"
                                : "Built-in"}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {r.page ? (
                              <>
                                {formatDateTime(r.page.updatedAt)}
                                <span className="block text-xs">
                                  {r.page.updatedBy}
                                </span>
                              </>
                            ) : (
                              "With the website"
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-2">
                              <Link href={editHref} className="btn-secondary">
                                Edit
                              </Link>
                              {!r.page && (
                                <button
                                  onClick={() => void hideBuiltIn(r)}
                                  disabled={busy}
                                  className="btn-secondary"
                                >
                                  Hide
                                </button>
                              )}
                              {r.page && (
                                <button
                                  onClick={() => setRemove(r)}
                                  disabled={busy}
                                  className="btn-secondary text-destructive"
                                >
                                  {r.file ? "Undo changes" : "Delete"}
                                </button>
                              )}
                            </div>
                          </td>
                        </>
                      );
                    };
                    if (!sortable)
                      return rows.map((r) => (
                        <tr
                          key={r.slug}
                          className="border-t border-border hover:bg-accent/50"
                        >
                          {cells(r)}
                        </tr>
                      ));
                    return (
                      <>
                        {liveRows.map((r) => (
                          <SortableTr
                            key={r.slug}
                            id={r.slug}
                            label={r.title}
                            disabled={saving}
                          >
                            {cells(r)}
                          </SortableTr>
                        ))}
                        {rows
                          .filter((r) => !isLive(r))
                          .map((r) => (
                            <tr
                              key={r.slug}
                              className="border-t border-border hover:bg-accent/50"
                            >
                              <td />
                              {cells(r)}
                            </tr>
                          ))}
                      </>
                    );
                  })()}
                </tbody>
              </table>
            </div>
          </SortableRows>
        )}
      </div>

      <ConfirmDialog
        open={!!remove}
        onOpenChange={(o) => !o && setRemove(null)}
        title={remove?.file ? "Undo the changes?" : "Delete this page?"}
        description={
          remove?.file
            ? `Your version of "${remove.title}" is deleted and the website shows the built-in page again.`
            : `"${remove?.title}" is deleted and leaves the website within a minute. This can't be undone.`
        }
        confirmLabel={remove?.file ? "Undo changes" : "Delete"}
        busy={busy}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

export default function AdminContentPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ContentList />
    </Suspense>
  );
}
