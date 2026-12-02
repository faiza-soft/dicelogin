import fs from "fs";
import path from "path";
import { describe, expect, it, vi } from "vitest";

// What preload.ts puts on window.dicelogin must match what the app expects (src/types/desktop.d.ts):
// the same groups, and every function in the right group. (A function in the wrong group broke the
// app once — no type-check covers this file against the app's types.)

let exposed: Record<string, unknown> = {};
vi.mock("electron", () => ({
  contextBridge: { exposeInMainWorld: (_: string, api: Record<string, unknown>) => (exposed = api) },
  ipcRenderer: { invoke: vi.fn(), on: vi.fn(), removeListener: vi.fn(), send: vi.fn() },
}));

/** interface name → its member names (top level only) */
const interfaces = (src: string) => {
  const out = new Map<string, string[]>();
  for (const m of src.matchAll(/interface (\w+) \{\n([\s\S]*?)\n\}/g)) {
    const members = [...m[2].matchAll(/^ {2}(\w+)\??:/gm)].map((x) => x[1]);
    out.set(m[1], members);
  }
  return out;
};

describe("preload API matches the app's types", () => {
  it("every group and function is where the app looks for it", async () => {
    await import("./preload");
    const src = fs.readFileSync(path.join(__dirname, "..", "src", "types", "desktop.d.ts"), "utf8");
    const all = interfaces(src);
    // window.dicelogin's groups: "    name?: InterfaceName;"
    const dicelogin = /dicelogin\?: \{\n([\s\S]*?)\n {2}\};/.exec(src)![1];
    const groups = [...dicelogin.matchAll(/^ {4}(\w+)\?: (\w+);/gm)].map((m) => ({ name: m[1], type: m[2] }));
    expect(groups.length).toBeGreaterThan(5);

    const problems: string[] = [];
    for (const g of groups) {
      const api = exposed[g.name] as Record<string, unknown> | undefined;
      if (!api) {
        problems.push(`window.dicelogin.${g.name} is missing`);
        continue;
      }
      for (const member of all.get(g.type) ?? []) {
        if (typeof api[member] !== "function") problems.push(`window.dicelogin.${g.name}.${member} is missing`);
      }
    }
    expect(problems).toEqual([]);
  });
});
