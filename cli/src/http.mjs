// Calls to the cloud API (api.dicelogin.com) and the Local API (127.0.0.1, the desktop app).

export class ApiError extends Error {
  /** @param {string} message @param {number} status @param {string | undefined} code */
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * @param {{ base: string, key: string, fetch?: typeof fetch, where: string }} target
 * @param {string} method
 * @param {string} path  e.g. "/profiles" (may carry a query)
 * @param {unknown} [body]
 * @param {Record<string, string>} [headers]
 */
export const call = async (target, method, path, body, headers = {}) => {
  if (!target.key) throw new ApiError(`No API key. Run "dicelogin login" or set DICELOGIN_KEY.`, 0, "NO_KEY");
  const doFetch = target.fetch ?? fetch;
  let res;
  try {
    res = await doFetch(target.base + path, {
      method,
      headers: {
        Authorization: `Bearer ${target.key}`,
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        "User-Agent": "dicelogin-cli",
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    const hint = target.where === "local" ? " Is DiceLogin open, with Settings → Local API turned on?" : "";
    throw new ApiError(`Can't reach ${target.base}.${hint} (${err instanceof Error ? err.message : String(err)})`, 0, "UNREACHABLE");
  }
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text.slice(0, 300) };
  }
  if (!res.ok || data?.success === false) {
    const msg = data?.message || data?.error || `${res.status} ${res.statusText}`;
    const wait = res.status === 429 && res.headers.get("retry-after") ? ` Try again in ${res.headers.get("retry-after")} s.` : "";
    throw new ApiError(String(msg) + wait, res.status, data?.code);
  }
  return data;
};
