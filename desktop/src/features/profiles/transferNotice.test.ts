import { describe, expect, it } from "vitest";
import { noBackupNotice } from "./transferNotice";

const text = (n: ReturnType<typeof noBackupNotice>) => (n ? `${n.which}${n.list ? ` (${n.list})` : ""}${n.rest}` : null);

describe("send dialog: profiles without a cloud backup", () => {
  it("says nothing when every profile has one", () => {
    expect(noBackupNotice(3, [])).toBeNull();
  });

  it("one profile", () => {
    expect(text(noBackupNotice(1, ["Shop"]))).toBe(
      "This profile has no cloud backup yet, so only its settings will move — not the signed-in sites or history. To send the browser data too, open and close it once with cloud sync on, then transfer.",
    );
  });

  it("all of several", () => {
    const t = text(noBackupNotice(2, ["Shop", "Mail"]))!;
    expect(t.startsWith("None of these profiles has a cloud backup yet, so only their settings will move")).toBe(true);
    expect(t).toContain("open and close them once");
  });

  it("some of several, named (up to 5)", () => {
    expect(noBackupNotice(10, ["a", "b"])).toMatchObject({ which: "2 of these profiles have no cloud backup yet", list: "a, b" });
    expect(noBackupNotice(10, ["a", "b", "c", "d", "e", "f"])!.list).toBe("a, b, c, d, e…");
    expect(noBackupNotice(10, ["a"])!.rest).toContain("only its settings");
  });
});
