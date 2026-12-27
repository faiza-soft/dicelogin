import axios, { AxiosError, InternalAxiosRequestConfig, AxiosInstance } from "axios";
import { askPin, unlockHeader } from "@/store/pinStore";

declare module "axios" {
  interface AxiosRequestConfig {
    /** false: a profile PIN is not asked for here (the 423 error comes back instead) */
    pinPrompt?: boolean;
    /** profile names for the PIN dialog */
    pinNames?: Record<string, string>;
  }
}

const baseURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

// ─── Auth transport ──────────────────────────────────────────
// Desktop app (Electron): Bearer token — access token শুধু memory-তে, refresh token
//   Windows DPAPI দিয়ে encrypted (window.dicelogin.session)। Backend যেকোনো domain-এ চলতে পারে।
// Browser: httpOnly cookie (আগের মতো)।

const session = () => (typeof window !== "undefined" ? window.dicelogin?.session : undefined);
export const isDesktopAuth = () => !!session();

let accessToken: string | null = null;

/** Login / signup / refresh-এর response থেকে token রাখা (শুধু desktop) */
export const storeTokens = async (data: { accessToken?: string; refreshToken?: string }) => {
  const s = session();
  if (!s || !data.accessToken || !data.refreshToken) return;
  accessToken = data.accessToken;
  await s.set(data.refreshToken);
};

export const clearTokens = async () => {
  accessToken = null;
  await session()?.clear();
};

/** The current access token (desktop) — for the remote-control stream, which axios can't carry */
export const currentAccessToken = () => accessToken;
export const apiBaseUrl = baseURL;

export const getStoredRefreshToken = async () => (await session()?.get()) ?? null;

// ─── Team (workspace) ────────────────────────────────────────
// অন্য কারো team-এ কাজ করলে তার id — প্রতিটা request-এ পাঠানো হয়
export const WORKSPACE_KEY = "dicelogin.workspace";
/** a message to show after the app leaves a team on its own (sessionStorage) */
export const WORKSPACE_NOTICE_KEY = "dicelogin.workspace-notice";

export const readStoredWorkspace = () => {
  try {
    return typeof window !== "undefined" ? localStorage.getItem(WORKSPACE_KEY) : null;
  } catch {
    return null;
  }
};

const workspaceHeader = (config: InternalAxiosRequestConfig) => {
  const ws = readStoredWorkspace();
  if (ws) config.headers.set("X-DiceLogin-Workspace", ws);
  return config;
};

const desktopHeaders = (config: InternalAxiosRequestConfig) => {
  if (!isDesktopAuth()) return config;
  config.headers.set("X-DiceLogin-Client", "desktop");
  if (accessToken) config.headers.set("Authorization", `Bearer ${accessToken}`);
  return config;
};

// 🔐 main api
const api: AxiosInstance = axios.create({ baseURL, withCredentials: true });

// 🔄 separate refresh instance (no response interceptor)
const refreshApi: AxiosInstance = axios.create({ baseURL, withCredentials: true });

api.interceptors.request.use(desktopHeaders);
api.interceptors.request.use(workspaceHeader);
// unlocked profiles (PIN entered) — the server only accepts each token from the person it was made for
api.interceptors.request.use((config) => {
  const unlock = unlockHeader();
  if (unlock && /\/(profiles|sync)\//.test(config.url ?? "")) config.headers.set("X-Profile-Unlock", unlock);
  return config;
});
refreshApi.interceptors.request.use(desktopHeaders);

type QueueItem = {
  resolve: (value?: unknown) => void;
  reject: (error?: unknown) => void;
};

let isRefreshing = false;
let queue: QueueItem[] = [];

const processQueue = (error?: unknown) => {
  queue.forEach((p) => (error ? p.reject(error) : p.resolve()));
  queue = [];
};

/** Desktop: stored refresh token body-তে; browser: cookie */
const refreshSession = async () => {
  if (isDesktopAuth()) {
    const refreshToken = await getStoredRefreshToken();
    if (!refreshToken) throw new Error("No saved session");
    const { data } = await refreshApi.post("/auth/refresh", { refreshToken });
    await storeTokens(data);
    return;
  }
  await refreshApi.post("/auth/refresh");
};

api.interceptors.response.use(
  (response) => response,

  async (error: AxiosError) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

    if (!originalRequest || !error.response) return Promise.reject(error);

    // Team থেকে বাদ দেওয়া হয়েছে — নিজের workspace-এ ফিরে নতুন করে লোড
    const code = (error.response.data as { error?: { code?: string } } | undefined)?.error?.code;
    // (or the team's owner allows only some internet addresses, and this isn't one)
    if (error.response.status === 403 && (code === "NOT_A_MEMBER" || code === "TEAM_IP_NOT_ALLOWED") && readStoredWorkspace()) {
      try {
        localStorage.removeItem(WORKSPACE_KEY);
        const message = (error.response.data as { message?: string } | undefined)?.message;
        if (code === "TEAM_IP_NOT_ALLOWED" && message) sessionStorage.setItem(WORKSPACE_NOTICE_KEY, message);
      } catch {
        /* storage নেই */
      }
      window.location.assign("/dashboard/");
      return Promise.reject(error);
    }
    if (originalRequest.url?.includes("/auth/refresh")) return Promise.reject(error);

    // a profile with a PIN — ask for it, then try once more
    const pinIds = (error.response.data as { error?: { details?: { profileIds?: string[] } } } | undefined)?.error?.details?.profileIds;
    const pinRequest = originalRequest as typeof originalRequest & { _pinRetry?: boolean };
    if (error.response.status === 423 && code === "PIN_REQUIRED" && pinIds?.length && originalRequest.pinPrompt !== false && !pinRequest._pinRetry) {
      pinRequest._pinRetry = true;
      for (const id of pinIds) await askPin(id, originalRequest.pinNames?.[id]);
      return api.request(originalRequest);
    }

    // expired / missing access token → একবার refresh করে আবার চেষ্টা
    if (error.response.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          queue.push({ resolve: () => resolve(api.request(originalRequest)), reject });
        });
      }

      isRefreshing = true;
      try {
        await refreshSession();
        processQueue();
        return api.request(originalRequest);
      } catch (err) {
        processQueue(err);
        // only a session the server ended (401/403, or none saved) means signing in again; no internet or a
        // short server outage (5xx) keeps the saved session, so the app works again once it's back
        const status = (err as AxiosError | undefined)?.response?.status;
        const ended = status === 401 || status === 403 || (err instanceof Error && err.message === "No saved session");
        if (isDesktopAuth() && ended) await clearTokens();
        // an outage: answer with the refresh's own error (5xx / no network), so the app shows "can't reach" and not sign-in
        return Promise.reject(ended || !(err as AxiosError | undefined)?.isAxiosError ? error : err);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  },
);

export default api;
