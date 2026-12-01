import { describe, expect, it } from "vitest";
import { decryptProfileFile, encryptProfileFile } from "./profileFile";

describe(".dicelogin files", () => {
  const content = { exportedAt: "2026-12-01T00:00:00Z", profiles: [{ name: "Shop", proxy: { password: "secret" } }] };

  it("round-trips with the right password and hides the content", async () => {
    const text = await encryptProfileFile(content, "correct horse");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("Shop");
    expect(await decryptProfileFile(text, "correct horse")).toEqual(content);
  });

  it("refuses a wrong password, a short password and other files", async () => {
    const text = await encryptProfileFile(content, "correct horse");
    await expect(decryptProfileFile(text, "wrong horse!")).rejects.toThrow(/Wrong password/);
    await expect(encryptProfileFile(content, "short")).rejects.toThrow(/8 characters/);
    await expect(decryptProfileFile('{"hello":1}', "x")).rejects.toThrow(/isn't a DiceLogin/);
  });
});
