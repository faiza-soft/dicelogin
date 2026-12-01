// Chrome cookies from a cloud copy, waiting to be written into the profile right after it starts
// (in memory only — never written to disk in plain text).
const pending = new Map<string, string>();

export const setPendingCookies = (id: string, json: string) => pending.set(id, json);

export const takePendingCookies = (id: string) => {
  const v = pending.get(id);
  pending.delete(id);
  return v ?? null;
};
