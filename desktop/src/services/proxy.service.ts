import api from "@/lib/api";

// Proxies page — /api/proxies

export type ProxyProtocol = "http" | "https" | "socks5" | "socks4" | "ssh";

export type SavedProxy = {
  id: string;
  name: string;
  type: ProxyProtocol;
  host: string;
  port: number;
  username: string | null;
  hasPassword: boolean;
  changeIpUrl: string | null;
  remark: string;
  checkedAt: string | null;
  checkStatus: "ok" | "failed" | null;
  checkIp: string | null;
  checkCountry: string | null;
  checkCity: string | null;
  checkError: string | null;
  checkIsp?: string | null;
  /** "residential" | "mobile" | "datacenter" */
  checkKind?: string | null;
  checkLatencyMs?: number | null;
  checkTimezone?: string | null;
  /** spam lists naming the IP, comma separated ("" = none, null = not known) */
  checkSpamLists?: string | null;
  checkKnownProxy?: boolean | null;
  createdAt: string;
  profileCount?: number;
};

export type SavedProxyInput = {
  name: string;
  type: ProxyProtocol;
  host: string;
  port: number;
  username: string | null;
  password: string | null;
  changeIpUrl: string | null;
  remark: string;
};

export type ImportResult = {
  imported: number;
  valid: number;
  errors: { line: number; text: string; reason: string }[];
};

export const listProxies = async (): Promise<SavedProxy[]> => (await api.get("/proxies")).data.proxies ?? [];

/** Edit form — password সহ */
export const getProxy = async (id: string): Promise<SavedProxy & { password: string | null }> =>
  (await api.get(`/proxies/${id}`)).data.proxy;

export const createProxy = async (input: SavedProxyInput): Promise<SavedProxy> =>
  (await api.post("/proxies", input)).data.proxy;

export const updateProxy = async (id: string, input: SavedProxyInput): Promise<SavedProxy> =>
  (await api.patch(`/proxies/${id}`, input)).data.proxy;

export const importProxies = async (text: string, type: ProxyProtocol, dryRun = false): Promise<ImportResult> =>
  (await api.post("/proxies/import", { text, type, dryRun })).data;

export const deleteProxies = async (ids: string[]): Promise<{ deleted: number }> =>
  (await api.post("/proxies/bulk-delete", { ids })).data;

export const checkProxies = async (ids: string[]): Promise<SavedProxy[]> =>
  (await api.post("/proxies/check", { ids })).data.proxies ?? [];

export const assignProxy = async (id: string, profileIds: string[]): Promise<{ assigned: number }> =>
  (await api.post(`/proxies/${id}/assign`, { profileIds })).data;

/** "HTTP · 1.2.3.4:8080" */
export const proxyAddress = (p: Pick<SavedProxy, "host" | "port">) => `${p.host}:${p.port}`;
export const proxyLabel = (p: Pick<SavedProxy, "name" | "host" | "port">) => p.name || proxyAddress(p);
