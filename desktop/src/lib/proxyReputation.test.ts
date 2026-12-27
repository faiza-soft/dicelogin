import { describe, expect, it } from "vitest";
import { reputationNote, savedSpamLists } from "./proxyReputation";

describe("proxy IP reputation", () => {
  it("clean, listed, known proxy, unknown", () => {
    expect(reputationNote([], false)).toEqual({ text: "Not on spam lists", warn: false });
    expect(reputationNote(["Spamhaus", "SpamCop"], false)).toEqual({ text: "On 2 spam lists: Spamhaus, SpamCop", warn: true });
    expect(reputationNote([], true)).toEqual({ text: "Not on spam lists · known as a proxy or VPN", warn: true });
    expect(reputationNote(null, true)).toEqual({ text: "Known as a proxy or VPN", warn: true });
    expect(reputationNote(null, false)).toBeNull();
  });

  it("reads what the server saved", () => {
    expect(savedSpamLists("")).toEqual([]);
    expect(savedSpamLists("Spamhaus,PSBL")).toEqual(["Spamhaus", "PSBL"]);
    expect(savedSpamLists(null)).toBeNull();
  });
});
