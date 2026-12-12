// The send dialog's note when some profiles have no cloud backup yet: only their settings would move.

/** null = nothing to say. `names` are the profiles without a backup, `count` all the profiles being sent. */
export const noBackupNotice = (count: number, names: string[]) => {
  if (!names.length || !count) return null;
  const one = names.length === 1;
  const which =
    count === 1
      ? "This profile has no cloud backup yet"
      : names.length >= count
        ? "None of these profiles has a cloud backup yet"
        : `${names.length} of these profiles have no cloud backup yet`;
  const list = count > 1 && names.length < count ? `${names.slice(0, 5).join(", ")}${names.length > 5 ? "…" : ""}` : "";
  return {
    which,
    list,
    rest: `, so only ${one ? "its" : "their"} settings will move — not the signed-in sites or history. To send the browser data too, open and close ${one ? "it" : "them"} once with cloud sync on, then transfer.`,
  };
};
