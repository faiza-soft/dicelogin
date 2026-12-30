import { describe, expect, it } from "vitest";
import { checksIn, section, withSection } from "../../scripts/fingerprint-report.mjs";

describe("monthly fingerprint report", () => {
  it("counts each check of a job's log once; a failure wins", () => {
    const log = "job\tstep\t2027-01-04T05:10:00Z   ✓ time zone\r\nx\ty\tz   ✗ canvas — got [1]\nx\ty\tz   ✓ canvas\nx\ty\tz   ✓ time zone\nsomething else";
    expect(checksIn(log)).toEqual({ total: 2, failed: ["canvas"] });
  });

  it("says what failed, and which kind of run it was", () => {
    const text = section([{ date: "2027-01-04", system: "Windows", total: 10, failed: ["canvas | <b>"] }], true);
    expect(text).toContain("| 2027-01-04 | Windows | 9 of 10 |");
    expect(text).toMatch(/did not pass:\n\n- 2027-01-04, Windows: canvas +b/);
    expect(section([], false)).toContain("No weekly run");
  });

  it("replaces only its own part of a report", () => {
    const md = "intro\n\n## Automatic checks\n\nold\n\n## Notes\n\nkept\n";
    expect(withSection(md, "## Automatic checks\n\nnew\n")).toBe("intro\n\n## Automatic checks\n\nnew\n\n## Notes\n\nkept\n");
    expect(withSection("intro\n", "## Automatic checks\n\nnew\n")).toBe("intro\n\n## Automatic checks\n\nnew\n");
  });
});
