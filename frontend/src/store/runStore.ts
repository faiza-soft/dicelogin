import { create } from "zustand";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import api from "@/lib/api";

export type RunState = "idle" | "starting" | "running" | "stopping";

const desktop = () => (typeof window !== "undefined" ? window.dicelogin?.browser : undefined);

type RunStore = {
  run: Record<string, RunState>;
  open: (id: string) => Promise<void>;
  stop: (id: string) => Promise<void>;
};

const message = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

/**
 * কোন profile-এর browser চলছে — Profiles ও Overview দুটোই এটা ব্যবহার করে।
 * Desktop app: browser এই PC-তে চলে (Electron launcher); state Electron থেকে আসে, তাই
 * user নিজে Chrome বন্ধ করলেও এখানে আপডেট হয়। সাধারণ browser-এ: পুরনো server launcher।
 */
export const useRunStore = create<RunStore>((set) => {
  const setState = (id: string, state: RunState) => set((s) => ({ run: { ...s.run, [id]: state } }));

  // Desktop: শুরুতে চালু থাকা profile আর পরের পরিবর্তনগুলো শোনা
  const api_ = desktop();
  if (api_) {
    void api_.running().then((r) => {
      if (r.ok) set((s) => ({ run: { ...s.run, ...Object.fromEntries(r.data.map((id) => [id, "running" as RunState])) } }));
    });
    api_.onStatus(({ id, state }) => setState(id, state === "running" ? "running" : "idle"));
  }

  return {
    run: {},

    open: async (id) => {
      setState(id, "starting");
      const local = desktop();
      try {
        if (local) {
          // secret সহ profile backend থেকে, launch এই PC-তে
          const { data } = await api.get(`/profiles/${id}`);
          const result = await local.open(data.profile);
          if (!result.ok) throw new Error(result.error);
          setState(id, "running");
          void api.post(`/profiles/${id}/opened`).catch(() => {}); // "Last opened" — ব্যর্থ হলে launch-এ প্রভাব নেই
          return;
        }
        await api.post(`/profiles/${id}/open`);
        setState(id, "running");
      } catch (err) {
        if ((err as AxiosError).response?.status === 409) {
          setState(id, "running"); // already open
          return;
        }
        setState(id, "idle");
        toast.error(err instanceof AxiosError ? message(err, "Could not start the browser.") : (err as Error).message);
      }
    },

    stop: async (id) => {
      setState(id, "stopping");
      const local = desktop();
      try {
        if (local) {
          const result = await local.close(id);
          if (!result.ok) throw new Error(result.error);
          // "stopped" event এলে idle হয়; না এলেও নিচে idle
        } else {
          await api.post(`/profiles/${id}/close`);
        }
      } catch (err) {
        if ((err as AxiosError).response?.status !== 409) {
          toast.error(err instanceof AxiosError ? message(err, "Could not stop the browser.") : (err as Error).message);
        }
      } finally {
        setState(id, "idle");
      }
    },
  };
});
