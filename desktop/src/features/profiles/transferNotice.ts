import { tr } from "@/i18n/t";
// The send dialog's note when some profiles have no cloud backup yet: only their settings would move.

/** null = nothing to say. `names` are the profiles without a backup, `count` all the profiles being sent. */
export const noBackupNotice = (count: number, names: string[]) => {
  if (!names.length || !count) return null;
  const one = names.length === 1;
  const which =
    count === 1
      ? tr("This profile has no cloud backup yet")
      : names.length >= count
        ? tr("None of these profiles has a cloud backup yet")
        : tr("{n} of these profiles have no cloud backup yet", { n: names.length });
  const list = count > 1 && names.length < count ? `${names.slice(0, 5).join(", ")}${names.length > 5 ? "…" : ""}` : "";
  return {
    which,
    list,
    rest: one
      ? tr(", so only its settings will move — not the signed-in sites or history. To send the browser data too, open and close it once with cloud sync on, then transfer.")
      : tr(", so only their settings will move — not the signed-in sites or history. To send the browser data too, open and close them once with cloud sync on, then transfer."),
  };
};
