// Output: a plain table for people, JSON (--json) for scripts.

/** @param {Record<string, unknown>[]} rows @param {[string, (r: any) => unknown][]} columns */
export const table = (rows, columns) => {
  if (!rows.length) return "Nothing here.";
  const cells = rows.map((r) => columns.map(([, get]) => clean(get(r))));
  const widths = columns.map(([h], i) => Math.max(h.length, ...cells.map((c) => c[i].length)));
  const line = (vals) => vals.map((v, i) => (i === vals.length - 1 ? v : v.padEnd(widths[i]))).join("  ").trimEnd();
  return [line(columns.map(([h]) => h.toUpperCase())), ...cells.map(line)].join("\n");
};

const clean = (v) => {
  if (v === null || v === undefined || v === "") return "-";
  const s = Array.isArray(v) ? v.join(", ") : String(v);
  // one line per row, and no terminal control characters from names a person typed
  return s.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").slice(0, 60);
};

export const browserName = (t) => (t === "firefox" ? "DiceFox" : t === "chromium" ? "DiceCore" : t);

export const proxyText = (p) => (p && p.host ? `${p.type ?? "http"}://${p.host}:${p.port}` : "");

export const ago = (iso, now = Date.now()) => {
  if (!iso) return "";
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  if (!Number.isFinite(s)) return "";
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
