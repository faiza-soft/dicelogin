import toast from "react-hot-toast";
import { tr, trn } from "@/i18n/t";

export const sizeText = (bytes: number) => {
  const mb = bytes / 1024 / 1024;
  return mb >= 1024 ? tr("{n} GB", { n: (mb / 1024).toFixed(1) }) : tr("{n} MB", { n: Math.round(mb) });
};

/** Told to every place that shows the size of the cache */
export const CACHE_CLEARED = "dicelogin:cache-cleared";

/** Empty the cache of these profiles (null: all on this computer) and say how much space came free */
export const clearCacheOf = async (ids: string[] | null) => {
  const r = await window.dicelogin?.storage?.clearCache(ids);
  if (!r) return;
  if (!r.ok) {
    toast.error(tr("Could not clear the cache."));
    return;
  }
  window.dispatchEvent(new Event(CACHE_CLEARED));
  const { freed, skipped } = r.data;
  const note = skipped ? ` ${trn(skipped, "{n} open profile was left alone.", "{n} open profiles were left alone.")}` : "";
  if (freed >= 1024 * 1024) toast.success(tr("Cache cleared: {size} freed.", { size: sizeText(freed) }) + note);
  else toast(tr("There was no cache to clear.") + note);
};
