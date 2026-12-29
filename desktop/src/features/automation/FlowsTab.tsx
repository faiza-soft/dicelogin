"use client";

import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";

import { useCallback, useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Circle, Loader2, Pencil, Plus, Square, Trash2, Workflow } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import EmptyState from "@/components/common/EmptyState";
import { btn } from "@/components/common/buttons";
import { inputClass } from "@/features/dashboard/components/newProfile/fields";
import { deleteFlow, listFlows, saveFlow, type Flow, type FlowStep } from "@/services/automation.service";
import { useRunStore } from "@/store/runStore";
import { useCan } from "@/store/workspaceStore";
import StepsEditor, { newStep } from "./StepsEditor";
import { tr, trn } from "@/i18n/t";

const message = (err: unknown, fallback: string) => (err as AxiosError<{ message?: string }>).response?.data?.message || (err as Error).message || fallback;

export default function FlowsTab() {
  const can = useCan();
  const [flows, setFlows] = useState<Flow[] | null>(null);
  const [editing, setEditing] = useState<Flow | "new" | null>(null);
  const [remove, setRemove] = useState<Flow | null>(null);
  const { pageItems, pager } = useClientPage(flows ?? [], "flows");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setFlows(await listFlows());
    } catch (err) {
      toast.error(message(err, tr("Could not load flows.")));
      setFlows([]);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!flows) return <Loader2 size={18} className="mx-auto my-10 animate-spin text-muted-foreground" />;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{tr("Steps the browser does for you on DiceCore profiles: open pages, click, type, read text. Run them from Profiles → Run, or on a schedule.")}</p>
        {can.edit && (
          <button className={btn.primary} onClick={() => setEditing("new")}>
            <Plus size={15} /> {tr("New flow")}
          </button>
        )}
      </div>
      {!flows.length ? (
        <EmptyState icon={Workflow} title={tr("No flows yet")} description={tr("Make one step by step, or record what you do in a profile.")} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <ul className="divide-y divide-border">
          {pageItems.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <Workflow size={15} className="text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">{f.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {trn(f.steps.length, "{n} step", "{n} steps")}
                  {f.description ? ` · ${f.description}` : ""}
                </p>
              </div>
              {can.edit && (
                <>
                  <button className={btn.ghost} onClick={() => setEditing(f)}>
                    <Pencil size={14} /> {tr("Edit")}
                  </button>
                  <button aria-label={tr("Delete flow")} className="rounded-md p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => setRemove(f)}>
                    <Trash2 size={14} />
                  </button>
                </>
              )}
            </li>
          ))}
          </ul>
          <Pagination {...pager} />
        </div>
      )}
      {editing && <FlowEditor flow={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={load} />}
      <ConfirmDialog
        open={!!remove}
        onOpenChange={(o) => !o && setRemove(null)}
        title={tr("Delete \"{name}\"?", { name: remove?.name })}
        description={tr("Schedules using this flow will fail until you choose another one.")}
        confirmLabel={tr("Delete flow")}
        busy={busy}
        onConfirm={async () => {
          if (!remove) return;
          setBusy(true);
          try {
            await deleteFlow(remove.id);
            setRemove(null);
            await load();
          } catch (err) {
            toast.error(message(err, tr("Could not delete.")));
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

function FlowEditor({ flow, onClose, onSaved }: { flow: Flow | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(flow?.name ?? "");
  const [description, setDescription] = useState(flow?.description ?? "");
  const [steps, setSteps] = useState<FlowStep[]>(flow?.steps ?? [newStep("goto")]);
  const [busy, setBusy] = useState(false);
  const run = useRunStore((s) => s.run);
  const openIds = Object.entries(run)
    .filter(([, st]) => st === "running")
    .map(([id]) => id);
  const [recordIn, setRecordIn] = useState("");
  const [recording, setRecording] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});

  useEffect(() => {
    // names of the open profiles, for the recorder's list
    if (!openIds.length) return;
    import("@/lib/api").then(({ default: api }) =>
      api
        .get("/profiles")
        .then(({ data }) => setNames(Object.fromEntries((data.profiles as { id: string; name: string }[]).map((p) => [p.id, p.name]))))
        .catch(() => undefined),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openIds.join(",")]);

  const save = async () => {
    setBusy(true);
    try {
      await saveFlow(flow?.id ?? null, { name: name.trim(), description: description.trim(), steps });
      toast.success(tr("Flow saved"));
      onSaved();
      onClose();
    } catch (err) {
      toast.error(message(err, tr("Could not save the flow.")));
    } finally {
      setBusy(false);
    }
  };

  const startRecording = async () => {
    const api = window.dicelogin?.tasks;
    if (!api || !recordIn) return;
    const r = await api.recordStart(recordIn);
    if (!r.ok) return toast.error(r.error);
    setRecording(recordIn);
    toast(tr("Recording — use the profile's browser, then press Stop."), { icon: "⏺️" });
  };
  const stopRecording = async () => {
    const api = window.dicelogin?.tasks;
    if (!api || !recording) return;
    const r = await api.recordStop(recording);
    setRecording(null);
    if (!r.ok) return toast.error(r.error);
    const got = r.data as FlowStep[];
    if (!got.length) return toast(tr("Nothing was recorded."));
    // a new flow that only has the empty first step: replace it
    setSteps((cur) => (cur.length === 1 && cur[0].type === "goto" && cur[0].url === "https://" ? got : [...cur, ...got]));
    toast.success(trn(got.length, "{n} step added", "{n} steps added"));
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && !recording && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{flow ? tr("Edit flow") : tr("New flow")}</DialogTitle>
          <DialogDescription>
            {tr("Use CSS selectors to point at things on the page. Text can use {{profile.name}}, values you give the run, and values a “Read text” step saved.")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2">
          <input autoFocus className={inputClass} placeholder={tr("Name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <input className={inputClass} placeholder={tr("Description (optional)")} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-border p-2.5 text-sm">
          {recording ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-destructive">
                <Circle size={10} className="animate-pulse fill-current" /> {tr("Recording in")} {names[recording] || tr("the profile")}…
              </span>
              <button className={btn.secondary} onClick={stopRecording}>
                <Square size={13} /> {tr("Stop and add steps")}
              </button>
            </>
          ) : (
            <>
              <span className="text-muted-foreground">{tr("Record from an open DiceCore profile:")}</span>
              <select className={`${inputClass} w-56`} value={recordIn} onChange={(e) => setRecordIn(e.target.value)} aria-label={tr("Profile to record in")}>
                <option value="">{openIds.length ? tr("Choose a profile…") : tr("Open a profile first")}</option>
                {openIds.map((id) => (
                  <option key={id} value={id}>
                    {names[id] || id}
                  </option>
                ))}
              </select>
              <button className={btn.secondary} disabled={!recordIn} onClick={startRecording}>
                <Circle size={12} className="fill-destructive text-destructive" /> {tr("Record")}
              </button>
              <span className="text-xs text-subtle-foreground">{tr("Password fields are saved as {{password}}, never what you type.")}</span>
            </>
          )}
        </div>

        <StepsEditor steps={steps} onChange={setSteps} />

        <DialogFooter>
          <button className={btn.ghost} onClick={onClose} disabled={busy || !!recording}>
            {tr("Cancel")}
          </button>
          <button className={btn.primary} onClick={save} disabled={busy || !!recording || !name.trim() || !steps.length}>
            {busy && <Loader2 size={15} className="animate-spin" />} {tr("Save flow")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
