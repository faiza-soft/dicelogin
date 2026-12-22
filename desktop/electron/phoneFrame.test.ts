import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { framePageHeight, writePhoneFrame } from "./phoneFrame";

describe("phone frame", () => {
  it("writes the frame Chrome loads as its DevTools", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "frame-"));
    try {
      const url = writePhoneFrame(dir, { label: "iPhone", width: 393, height: framePageHeight(852) });
      expect(url).toMatch(/^file:\/\/\/.+\/phone_frame\/$/);
      for (const f of ["devtools_app.html", "inspector.html", "frame.css", "frame.js"]) expect(fs.existsSync(path.join(dir, "phone_frame", f))).toBe(true);
      const js = fs.readFileSync(path.join(dir, "phone_frame", "frame.js"), "utf8");
      expect(js).toContain('{"label":"iPhone","width":393,"height":733}');
      expect(js).toContain("setInspectedPageBounds");
      // no DevTools commands: pages can't tell the frame is there
      expect(js).not.toContain("dispatchProtocolMessage");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
