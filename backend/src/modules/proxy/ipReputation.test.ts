import { describe, expect, it } from "vitest";
import { spamListsFor } from "./ipReputation.js";

const err = (code: string) => Object.assign(new Error(code), { code });

describe("spam lists", () => {
  it("asks each list with the reversed IP and names the ones that list it", async () => {
    const asked: string[] = [];
    const r = await spamListsFor("1.2.3.4", async (name) => {
      asked.push(name);
      if (name.endsWith("zen.spamhaus.org")) return ["127.0.0.4"];
      if (name.endsWith("bl.spamcop.net")) return ["127.0.0.2"];
      throw err("ENOTFOUND");
    });
    expect(asked).toContain("4.3.2.1.zen.spamhaus.org");
    expect(r).toEqual({ listed: ["Spamhaus", "SpamCop"], checked: 5 });
  });

  it("a refused or failed answer is neither listed nor clean", async () => {
    const r = await spamListsFor("1.2.3.4", async (name) => {
      if (name.endsWith("zen.spamhaus.org")) return ["127.255.255.254"];
      if (name.endsWith("bl.spamcop.net")) throw err("ETIMEOUT");
      if (name.endsWith("psbl.surriel.com")) return new Promise<string[]>(() => undefined);
      throw err("ENOTFOUND");
    }, 50);
    expect(r).toEqual({ listed: [], checked: 2 });
  });

  it("IPv6 and nonsense are not asked", async () => {
    const never = async (): Promise<string[]> => {
      throw new Error("asked");
    };
    expect(await spamListsFor("2001:db8::1", never)).toEqual({ listed: [], checked: 0 });
    expect(await spamListsFor("nope", never)).toEqual({ listed: [], checked: 0 });
  });
});
