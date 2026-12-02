import { describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({ ipcMain: { handle: vi.fn() }, app: { getPath: () => "" } }));
vi.mock("./launcher", () => ({ runningPids: () => [] }));

// vi.mock calls are hoisted above this import
import { cpuPercent, parseProcessLines, treeOf } from "./resources";

describe("parseProcessLines", () => {
  it("reads 'pid parent memory cpu' lines and skips junk", () => {
    expect(parseProcessLines("10 1 2048 5000\r\n11 10 1024 300\r\n\r\nbad line\n12 x 1 1\n")).toEqual([
      { pid: 10, parent: 1, memory: 2048, cpu100ns: 5000 },
      { pid: 11, parent: 10, memory: 1024, cpu100ns: 300 },
    ]);
  });
});

describe("treeOf", () => {
  const procs = [
    { pid: 10, parent: 1, memory: 100, cpu100ns: 0 },
    { pid: 11, parent: 10, memory: 50, cpu100ns: 0 },
    { pid: 12, parent: 11, memory: 25, cpu100ns: 0 },
    { pid: 20, parent: 1, memory: 999, cpu100ns: 0 }, // another browser
  ];
  it("takes the browser and every process under it, nothing else", () => {
    expect(treeOf(10, procs).map((p) => p.pid).sort()).toEqual([10, 11, 12]);
  });
  it("survives a parent loop (reused process ids)", () => {
    expect(treeOf(1, [{ pid: 1, parent: 2, memory: 1, cpu100ns: 0 }, { pid: 2, parent: 1, memory: 1, cpu100ns: 0 }])).toHaveLength(2);
  });
});

describe("cpuPercent", () => {
  it("is null on the first sample", () => {
    expect(cpuPercent([], null, 0, 4)).toBeNull();
  });
  it("one core busy for the whole second on a 4-core computer = 25%", () => {
    const prev = new Map([[10, 0]]);
    // 1 s of CPU = 10,000,000 × 100 ns
    expect(cpuPercent([{ pid: 10, parent: 1, memory: 0, cpu100ns: 10_000_000 }], prev, 1000, 4)).toBe(25);
  });
  it("counts a process that started since the last sample", () => {
    const prev = new Map([[10, 0]]);
    const tree = [
      { pid: 10, parent: 1, memory: 0, cpu100ns: 0 },
      { pid: 11, parent: 10, memory: 0, cpu100ns: 5_000_000 },
    ];
    expect(cpuPercent(tree, prev, 1000, 1)).toBe(50);
  });
});
