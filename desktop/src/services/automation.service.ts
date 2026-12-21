import api from "@/lib/api";

// Automation (P6): flows, runs, schedules — /api/flows, /api/runs, /api/schedules, /api/tasks

export type FlowStep =
  | { type: "goto"; url: string }
  | { type: "waitFor"; selector: string; timeoutMs: number }
  | { type: "click"; selector: string }
  | { type: "type"; selector: string; text: string; clear: boolean }
  | { type: "press"; key: string }
  | { type: "scroll"; selector?: string; pixels: number }
  | { type: "wait"; minMs: number; maxMs: number }
  | { type: "screenshot"; name: string }
  | { type: "extract"; selector: string; saveAs: string; attribute?: string }
  | { type: "ifExists"; selector: string; then: FlowStep[]; else: FlowStep[] }
  | { type: "repeat"; times: number; steps: FlowStep[] }
  | { type: "stop"; message: string };

export type Flow = { id: string; name: string; description: string; steps: FlowStep[]; createdBy: string; updatedAt: string };

export type RunKind = "open" | "close" | "flow" | "script" | "cookies";
export type RunParams = {
  closeAfterMin?: number;
  headless?: boolean;
  closeWhenDone?: boolean;
  timeoutMin?: number;
  /** Cookie Robot */
  sites?: string[];
  pagesPerSite?: number;
  minSeconds?: number;
  maxSeconds?: number;
  common?: Record<string, string>;
  vars?: Record<string, Record<string, string>>;
};

export type TaskStatus = "queued" | "running" | "done" | "failed" | "cancelled" | "missed";
export type RunSummary = {
  id: string;
  name: string;
  kind: RunKind;
  source: string;
  createdBy: string;
  createdAt: string;
  total: number;
  finished: boolean;
  counts: Record<TaskStatus, number>;
};
export type Task = {
  id: string;
  profileId: string;
  profileName: string;
  status: TaskStatus;
  deviceName: string;
  error: string | null;
  log: string | null;
  result: Record<string, unknown> | null;
  claimedAt: string | null;
  finishedAt: string | null;
};
export type RunDetail = RunSummary & { tasks: Task[] };

export type Schedule = {
  id: string;
  name: string;
  profileIds: string[];
  groupId: string | null;
  action: "open" | "flow" | "script" | "cookies";
  flowId: string | null;
  scriptName: string | null;
  params: RunParams | null;
  mode: "times" | "interval";
  times: string[];
  days: number[];
  everyHours: number | null;
  timezone: string;
  deviceId: string;
  deviceName: string;
  active: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
};
export type ScheduleInput = Omit<Schedule, "id" | "lastRunAt" | "nextRunAt">;

/** What the worker claims */
export type ClaimedTask = {
  id: string;
  runId: string;
  profileId: string;
  profileName: string;
  kind: RunKind;
  scriptName: string | null;
  params: RunParams | null;
  flow: { id: string; name: string; steps: FlowStep[] } | null;
};

export const listFlows = async (): Promise<Flow[]> => (await api.get("/flows")).data.flows;
export const saveFlow = async (id: string | null, input: { name: string; description: string; steps: FlowStep[] }): Promise<Flow> =>
  (id ? await api.patch(`/flows/${id}`, input) : await api.post("/flows", input)).data.flow;
export const deleteFlow = async (id: string) => api.delete(`/flows/${id}`);

export type RunPage = { items: RunSummary[]; total: number; page: number; perPage: number; pages: number };
export const listRuns = async (page: number, perPage: number): Promise<RunPage> => (await api.get("/runs", { params: { page, perPage } })).data;
export const getRun = async (id: string): Promise<RunDetail> => (await api.get(`/runs/${id}`)).data.run;
export const startRun = async (input: {
  name?: string;
  kind: RunKind;
  profileIds: string[];
  flowId?: string | null;
  scriptName?: string | null;
  params?: RunParams;
  deviceId?: string | null;
  deviceName?: string;
}) => (await api.post("/runs", input)).data.run as { id: string; _count: { tasks: number } };
export const cancelRun = async (id: string) => (await api.post(`/runs/${id}/cancel`)).data as { cancelled: number };

export const listSchedules = async (): Promise<Schedule[]> => (await api.get("/schedules")).data.schedules;
export const saveSchedule = async (id: string | null, input: ScheduleInput): Promise<Schedule> =>
  (id ? await api.put(`/schedules/${id}`, input) : await api.post("/schedules", input)).data.schedule;
export const deleteSchedule = async (id: string) => api.delete(`/schedules/${id}`);
