// Profiles deleted forever: their browser data leaves this computer too. One that can't be deleted yet (files
// still in use) is remembered, and tried again the next time DiceLogin starts.

const KEY = "dicelogin.deleted-profiles";

const pending = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]") as string[];
  } catch {
    return [];
  }
};
const save = (ids: string[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* storage full */
  }
};

/** ids: only profiles the server says are gone for good. Without ids: what is left from before */
export const forgetDeleted = async (ids: string[] = []) => {
  const api = typeof window !== "undefined" ? window.dicelogin?.sync : undefined;
  if (!api?.forget) return;
  const todo = [...new Set([...pending(), ...ids])];
  if (!todo.length) return;
  save(todo);
  for (let i = 0; i < todo.length; i += 500) {
    const res = await api.forget(todo.slice(i, i + 500)).catch(() => null);
    if (!res?.ok) continue;
    const done = new Set(res.data);
    save(pending().filter((id) => !done.has(id)));
  }
};
