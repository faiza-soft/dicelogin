"use client";

import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { CalendarClock, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import EmptyState from "@/components/common/EmptyState";
import { btn } from "@/components/common/buttons";
import { inputClass } from "@/features/dashboard/components/newProfile/fields";
import api from "@/lib/api";
import { deleteSchedule, listFlows, listSchedules, saveSchedule, type Flow, type Schedule, type ScheduleInput } from "@/services/automation.service";
import CookieRobotFields from "./CookieRobotFields";
import { readLastRobot, robotForm, robotParams, robotReady, saveLastRobot } from "./cookieSites";
import { useCan } from "@/store/workspaceStore";
import { tr, trn } from "@/i18n/t";

const DAYS = [tr("Sun"), tr("Mon"), tr("Tue"), tr("Wed"), tr("Thu"), tr("Fri"), tr("Sat")];
const message = (err: unknown, fallback: string) => (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

type Pick = { id: string; name: string };

const describe = (s: Schedule, flows: Flow[]) => {
  const what =
    s.action === "open"
      ? s.params?.closeAfterMin
        ? tr("Open for {n} min", { n: s.params.closeAfterMin })
        : tr("Open")
      : s.action === "flow"
        ? tr("Run flow “{name}”", { name: flows.find((f) => f.id === s.flowId)?.name ?? tr("deleted flow") })
        : s.action === "cookies"
          ? trn(s.params?.sites?.length ?? 0, "Cookie Robot on {n} site", "Cookie Robot on {n} sites")
          : tr("Run script {name}", { name: s.scriptName });
  const when =
    s.mode === "interval"
      ? tr("every {n} h", { n: s.everyHours })
      : tr("{days} at {times}", { days: s.days.length && s.days.length < 7 ? s.days.map((d) => DAYS[d]).join(", ") : tr("every day"), times: s.times.join(", ") });
  return tr("{what} · {when} ({timezone}) · on {device}", { what, when, timezone: s.timezone, device: s.deviceName || tr("a computer") });
};

export default function SchedulesTab() {
  const can = useCan();
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [flows, setFlows] = useState<Flow[]>([]);
  const [editing, setEditing] = useState<Schedule | "new" | null>(null);
  const [remove, setRemove] = useState<Schedule | null>(null);
  const { pageItems, pager } = useClientPage(schedules ?? [], "schedules");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, f] = await Promise.all([listSchedules(), listFlows()]);
      setSchedules(s);
      setFlows(f);
    } catch (err) {
      toast.error(message(err, tr("Could not load schedules.")));
      setSchedules([]);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!schedules) return <Loader2 size={18} className="mx-auto my-10 animate-spin text-muted-foreground" />;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {tr("A schedule runs on the computer you choose, while DiceLogin is open there with tasks on. If it isn't, the run shows as missed — it doesn't run late.")}
        </p>
        {can.edit && (
          <button className={btn.primary} onClick={() => setEditing("new")}>
            <Plus size={15} /> {tr("New schedule")}
          </button>
        )}
      </div>
      {!schedules.length ? (
        <EmptyState icon={CalendarClock} title={tr("No schedules")} description={tr("Open profiles at set times, or run a flow every few hours.")} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <ul className="divide-y divide-border">
          {pageItems.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <CalendarClock size={15} className={s.active ? "text-primary" : "text-muted-foreground"} />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">
                  {s.name}
                  {!s.active && <span className="ml-2 text-xs font-normal text-muted-foreground">{tr("(off)")}</span>}
                </p>
                <p className="text-xs text-muted-foreground">{describe(s, flows)}</p>
                {s.active && s.nextRunAt && <p className="text-xs text-subtle-foreground">{tr("Next: {value}", { value: new Date(s.nextRunAt).toLocaleString() })}</p>}
              </div>
              {can.edit && (
                <>
                  <button className={btn.ghost} onClick={() => setEditing(s)}>
                    <Pencil size={14} /> {tr("Edit")}
                  </button>
                  <button aria-label={tr("Delete schedule")} className="rounded-md p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => setRemove(s)}>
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
      {editing && <ScheduleDialog schedule={editing === "new" ? null : editing} flows={flows} onClose={() => setEditing(null)} onSaved={load} />}
      <ConfirmDialog
        open={!!remove}
        onOpenChange={(o) => !o && setRemove(null)}
        title={tr("Delete \"{name}\"?", { name: remove?.name })}
        description={tr("It stops running. Past runs stay in the list.")}
        confirmLabel={tr("Delete schedule")}
        busy={busy}
        onConfirm={async () => {
          if (!remove) return;
          setBusy(true);
          try {
            await deleteSchedule(remove.id);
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

function ScheduleDialog({ schedule, flows, onClose, onSaved }: { schedule: Schedule | null; flows: Flow[]; onClose: () => void; onSaved: () => void }) {
  const [profiles, setProfiles] = useState<Pick[]>([]);
  const [groups, setGroups] = useState<Pick[]>([]);
  const [scripts, setScripts] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [f, setF] = useState<ScheduleInput>(() => ({
    name: schedule?.name ?? "",
    profileIds: schedule?.profileIds ?? [],
    groupId: schedule?.groupId ?? null,
    action: schedule?.action ?? "open",
    flowId: schedule?.flowId ?? null,
    scriptName: schedule?.scriptName ?? null,
    params: schedule?.params ?? { closeAfterMin: 30 },
    mode: schedule?.mode ?? "times",
    times: schedule?.times ?? ["09:00"],
    days: schedule?.days ?? [1, 2, 3, 4, 5],
    everyHours: schedule?.everyHours ?? 6,
    timezone: schedule?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    deviceId: schedule?.deviceId ?? "",
    deviceName: schedule?.deviceName ?? "",
    active: schedule?.active ?? true,
  }));
  const set = (patch: Partial<ScheduleInput>) => setF((x) => ({ ...x, ...patch }));
  const [robot, setRobot] = useState(() => (schedule?.action === "cookies" ? robotForm(schedule.params) : readLastRobot()));
  const [newTime, setNewTime] = useState("18:00");
  const [thisPc, setThisPc] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    void api.get("/profiles").then(({ data }) => setProfiles((data.profiles as (Pick & { quick?: boolean })[]).filter((p) => !p.quick).map((p) => ({ id: p.id, name: p.name }))));
    void api.get("/groups").then(({ data }) => setGroups((data.groups as Pick[]).map((g) => ({ id: g.id, name: g.name }))));
    void window.dicelogin?.tasks?.listScripts().then((r) => r?.ok && setScripts(r.data.scripts.map((s) => s.name)));
    void window.dicelogin?.app?.device?.().then((d) => {
      if (!d) return;
      setThisPc(d);
      setF((x) => (x.deviceId ? x : { ...x, deviceId: d.id, deviceName: d.name }));
    });
  }, []);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return profiles.filter((p) => !t || p.name.toLowerCase().includes(t)).slice(0, 200);
  }, [profiles, q]);

  const save = async () => {
    setBusy(true);
    try {
      await saveSchedule(schedule?.id ?? null, {
        ...f,
        name: f.name.trim(),
        ...(f.action === "cookies" ? { params: { headless: f.params?.headless, ...robotParams(robot) } } : {}),
        everyHours: f.mode === "interval" ? f.everyHours : null,
      });
      if (f.action === "cookies") saveLastRobot(robot);
      toast.success(tr("Schedule saved"));
      onSaved();
      onClose();
    } catch (err) {
      toast.error(message(err, tr("Could not save the schedule.")));
    } finally {
      setBusy(false);
    }
  };

  const target = f.groupId ? "group" : "profiles";

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{schedule ? tr("Edit schedule") : tr("New schedule")}</DialogTitle>
          <DialogDescription>{tr("Runs on the computer you choose, at times in the time zone you choose.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <input autoFocus className={inputClass} placeholder={tr("Name, e.g. Morning check")} value={f.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} />

          <fieldset className="space-y-2">
            <legend className="mb-1 font-medium text-foreground">{tr("Profiles")}</legend>
            <div className="flex gap-3">
              <label className="flex items-center gap-1.5">
                <input type="radio" className="accent-primary" checked={target === "profiles"} onChange={() => set({ groupId: null })} /> {tr("Chosen profiles")}
              </label>
              <label className="flex items-center gap-1.5">
                <input type="radio" className="accent-primary" checked={target === "group"} onChange={() => set({ groupId: groups[0]?.id ?? null, profileIds: [] })} disabled={!groups.length} />
                {tr("Every profile in a group")}
              </label>
            </div>
            {target === "group" ? (
              <select className={inputClass} value={f.groupId ?? ""} onChange={(e) => set({ groupId: e.target.value })} aria-label={tr("Group")}>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="rounded-md border border-border">
                <input className="h-8 w-full border-b border-border bg-transparent px-2 text-xs outline-none" placeholder={tr("Search profiles")} value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="custom-scrollbar max-h-40 overflow-y-auto p-1">
                  {shown.map((p) => (
                    <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-accent">
                      <input
                        type="checkbox"
                        className="size-3.5 accent-primary"
                        checked={f.profileIds.includes(p.id)}
                        onChange={(e) => set({ profileIds: e.target.checked ? [...f.profileIds, p.id] : f.profileIds.filter((x) => x !== p.id) })}
                      />
                      {p.name || tr("Untitled profile")}
                    </label>
                  ))}
                </div>
                <p className="border-t border-border px-2 py-1 text-xs text-muted-foreground">{tr("{n} chosen", { n: f.profileIds.length })}</p>
              </div>
            )}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-1 font-medium text-foreground">{tr("What to do")}</legend>
            <select className={inputClass} value={f.action} onChange={(e) => set({ action: e.target.value as ScheduleInput["action"] })} aria-label={tr("Action")}>
              <option value="open">{tr("Open the profiles")}</option>
              <option value="flow">{tr("Run a flow")}</option>
              <option value="cookies">{tr("Cookie Robot")}</option>
              <option value="script">{tr("Run a script (from this computer's scripts folder)")}</option>
            </select>
            {f.action === "open" && (
              <label className="flex items-center gap-2">
                {tr("Close after")}
                <input
                  type="number"
                  min={1}
                  max={1440}
                  className={`${inputClass} w-24`}
                  value={f.params?.closeAfterMin ?? ""}
                  onChange={(e) => set({ params: { ...f.params, closeAfterMin: e.target.value ? Number(e.target.value) : undefined } })}
                />
                {tr("minutes")} <span className="text-xs text-muted-foreground">{tr("(empty = leave open)")}</span>
              </label>
            )}
            {f.action === "flow" && (
              <select className={inputClass} value={f.flowId ?? ""} onChange={(e) => set({ flowId: e.target.value || null })} aria-label={tr("Flow")}>
                <option value="">{tr("Choose a flow…")}</option>
                {flows.map((fl) => (
                  <option key={fl.id} value={fl.id}>
                    {fl.name}
                  </option>
                ))}
              </select>
            )}
            {f.action === "script" && (
              <select className={inputClass} value={f.scriptName ?? ""} onChange={(e) => set({ scriptName: e.target.value || null })} aria-label={tr("Script")}>
                <option value="">{tr("Choose a script…")}</option>
                {scripts.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            )}
            {f.action === "cookies" && <CookieRobotFields value={robot} onChange={setRobot} />}
            {f.action !== "open" && (
              <label className="flex items-center gap-2">
                <input type="checkbox" className="accent-primary" checked={f.params?.headless === true} onChange={(e) => set({ params: { ...f.params, headless: e.target.checked } })} />
                {tr("Without a window (headless)")}
              </label>
            )}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-1 font-medium text-foreground">{tr("When")}</legend>
            <div className="flex gap-3">
              <label className="flex items-center gap-1.5">
                <input type="radio" className="accent-primary" checked={f.mode === "times"} onChange={() => set({ mode: "times" })} /> {tr("At set times")}
              </label>
              <label className="flex items-center gap-1.5">
                <input type="radio" className="accent-primary" checked={f.mode === "interval"} onChange={() => set({ mode: "interval" })} /> {tr("Every few hours")}
              </label>
            </div>
            {f.mode === "times" ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  {f.times.map((t) => (
                    <span key={t} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 font-mono text-xs">
                      {t}
                      <button aria-label={tr("Remove {t}", { t })} onClick={() => set({ times: f.times.filter((x) => x !== t) })} className="text-muted-foreground hover:text-destructive">
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  <input type="time" className={`${inputClass} w-28`} value={newTime} onChange={(e) => setNewTime(e.target.value)} aria-label={tr("Add a time")} />
                  <button className={btn.secondary} onClick={() => newTime && !f.times.includes(newTime) && set({ times: [...f.times, newTime].sort() })}>
                    <Plus size={13} /> {tr("Add time")}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((d, i) => (
                    <label key={d} className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs ${f.days.includes(i) ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}>
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={f.days.includes(i)}
                        onChange={(e) => set({ days: e.target.checked ? [...f.days, i] : f.days.filter((x) => x !== i) })}
                      />
                      {d}
                    </label>
                  ))}
                  <span className="self-center text-xs text-muted-foreground">{tr("(none = every day)")}</span>
                </div>
              </>
            ) : (
              <label className="flex items-center gap-2">
                {tr("Every")}
                <input type="number" min={1} max={168} className={`${inputClass} w-20`} value={f.everyHours ?? 6} onChange={(e) => set({ everyHours: Number(e.target.value) })} />
                {tr("hours")}
              </label>
            )}
            <label className="flex items-center gap-2">
              {tr("Time zone")}
              <input className={`${inputClass} w-56 font-mono text-xs`} value={f.timezone} onChange={(e) => set({ timezone: e.target.value })} />
            </label>
          </fieldset>

          <div className="space-y-1">
            <p className="font-medium text-foreground">{tr("Computer")}</p>
            <p className="text-muted-foreground">
              {f.deviceName || "—"}
              {thisPc && f.deviceId !== thisPc.id && (
                <button className="ml-2 text-primary hover:underline" onClick={() => set({ deviceId: thisPc.id, deviceName: thisPc.name })}>
                  {tr("Use this computer instead")}
                </button>
              )}
            </p>
            <p className="text-xs text-subtle-foreground">{tr("Turn on “Run tasks on this computer” there (Settings → Automation).")}</p>
          </div>

          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-primary" checked={f.active} onChange={(e) => set({ active: e.target.checked })} /> {tr("On")}
          </label>
        </div>
        <DialogFooter>
          <button className={btn.ghost} onClick={onClose} disabled={busy}>
            {tr("Cancel")}
          </button>
          <button className={btn.primary} onClick={save} disabled={busy || !f.name.trim() || !f.deviceId || (f.action === "cookies" && !robotReady(robot))}>
            {busy && <Loader2 size={15} className="animate-spin" />} {tr("Save schedule")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
