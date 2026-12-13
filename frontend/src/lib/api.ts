// API client — the browser calls the backend directly; sign-in lives in httpOnly cookies
// (dicelogin.com and api.dicelogin.com are the same site). An expired access token is
// refreshed once and the request retried.

import { refreshWebsite } from "./siteData";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

/** Team the user is working in (another account's id) — sent as X-DiceLogin-Workspace */
export const WORKSPACE_KEY = "dicelogin.workspace";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

type Options = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** don't send the team header (account-wide calls) */
  noWorkspace?: boolean;
  signal?: AbortSignal;
};

export const readWorkspace = () => {
  try {
    return typeof window !== "undefined" ? localStorage.getItem(WORKSPACE_KEY) : null;
  } catch {
    return null;
  }
};

export const setWorkspace = (id: string | null) => {
  try {
    if (id) localStorage.setItem(WORKSPACE_KEY, id);
    else localStorage.removeItem(WORKSPACE_KEY);
  } catch {
    /* storage unavailable */
  }
};

const buildUrl = (path: string, query?: Options["query"]) => {
  const url = new URL(API_URL.replace(/\/$/, "") + path);
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  return url.toString();
};

const send = (path: string, opts: Options) => {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const ws = opts.noWorkspace ? null : readWorkspace();
  if (ws) headers["X-DiceLogin-Workspace"] = ws;
  return fetch(buildUrl(path, opts.query), {
    method: opts.method ?? "GET",
    headers,
    credentials: "include",
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
  });
};

let refreshing: Promise<boolean> | null = null;

/** One refresh at a time; true = new cookies are set */
const refreshSession = () => {
  refreshing ??= fetch(buildUrl("/auth/refresh"), { method: "POST", credentials: "include" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
};

const toError = async (res: Response) => {
  const data = (await res.json().catch(() => null)) as
    | { message?: string; error?: { code?: string; details?: unknown } }
    | null;
  return new ApiError(data?.message || `Request failed (${res.status})`, res.status, data?.error?.code, data?.error?.details);
};

/** Admin changes the public website shows: after one, the website drops its cached copy */
const SITE_DATA_PATHS = /^\/admin\/(content|system\/(site|releases|minimum-version)|billing\/(plans|launch-promo))(\/|$)/;

export async function api<T = unknown>(path: string, opts: Options = {}): Promise<T> {
  let res: Response;
  try {
    res = await send(path, opts);
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError("Can't reach DiceLogin right now. Check your connection and try again.", 0, "NETWORK");
  }

  if (res.status === 401 && !path.startsWith("/auth/refresh") && !path.startsWith("/auth/login")) {
    if (await refreshSession()) res = await send(path, opts);
  }

  // Removed from the team — go back to the user's own workspace
  if (res.status === 403 && !opts.noWorkspace && readWorkspace()) {
    const err = await toError(res.clone());
    if (err.code === "NOT_A_MEMBER") {
      setWorkspace(null);
      res = await send(path, opts);
    }
  }

  if (!res.ok) throw await toError(res);
  if (opts.method && opts.method !== "GET" && SITE_DATA_PATHS.test(path)) void refreshWebsite();
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Readable message for a toast */
export const errorMessage = (err: unknown, fallback = "Something went wrong. Please try again.") =>
  err instanceof ApiError || err instanceof Error ? err.message || fallback : fallback;

/** Download a file the API makes (a CSV export): signed in by cookie, saved under the name the server gives */
export async function apiDownload(path: string, query?: Options["query"]) {
  const get = () => fetch(buildUrl(path, query), { credentials: "include" });
  let res: Response;
  try {
    res = await get();
    if (res.status === 401 && (await refreshSession())) res = await get();
  } catch {
    throw new ApiError("Can't reach DiceLogin right now. Check your connection and try again.", 0, "NETWORK");
  }
  if (!res.ok) throw await toError(res);
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "export.csv";
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
