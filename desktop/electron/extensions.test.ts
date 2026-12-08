import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("electron", () => ({ app: { getPath: () => os.tmpdir(), on: vi.fn() }, BrowserWindow: { getAllWindows: () => [] }, ipcMain: { handle: vi.fn(), on: vi.fn() } }));
import { isZipSymlink, unzipTo } from "./extensions";

// manifest.json, plus (BAD) an entry "escape" that is a link to ../../outside
const GOOD = "UEsDBBQAAAAAAH2GiF07r7G2GgAAABoAAAANAAAAbWFuaWZlc3QuanNvbnsibmFtZSI6IngiLCJ2ZXJzaW9uIjoiMSJ9UEsBAhQAFAAAAAAAfYaIXTuvsbYaAAAAGgAAAA0AAAAAAAAAAAAAAIABAAAAAG1hbmlmZXN0Lmpzb25QSwUGAAAAAAEAAQA7AAAARQAAAAAA";
const BAD = "UEsDBBQAAAAAAH2GiF07r7G2GgAAABoAAAANAAAAbWFuaWZlc3QuanNvbnsibmFtZSI6IngiLCJ2ZXJzaW9uIjoiMSJ9UEsDBBQAAAAAAAAAIQBASv+xDQAAAA0AAAAGAAAAZXNjYXBlLi4vLi4vb3V0c2lkZVBLAQIUABQAAAAAAH2GiF07r7G2GgAAABoAAAANAAAAAAAAAAAAAACAAQAAAABtYW5pZmVzdC5qc29uUEsBAhQDFAAAAAAAAAAhAEBK/7ENAAAADQAAAAYAAAAAAAAAAAAAAP+hRQAAAGVzY2FwZVBLBQYAAAAAAgACAG8AAAB2AAAAAAA=";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dl-unzip-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe("unpacking an extension", () => {
  it("tells links from files", () => {
    expect(isZipSymlink((0o120777 << 16) >>> 0)).toBe(true);
    expect(isZipSymlink((0o100644 << 16) >>> 0)).toBe(false);
    expect(isZipSymlink(0)).toBe(false); // zips made on Windows
  });

  it("unpacks an ordinary extension", async () => {
    const dir = path.join(tmp, "good", "unpacked");
    await unzipTo(Buffer.from(GOOD, "base64"), dir);
    expect(JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")).name).toBe("x");
  });

  it("refuses an extension with a link, and writes no link", async () => {
    const dir = path.join(tmp, "bad", "unpacked");
    await expect(unzipTo(Buffer.from(BAD, "base64"), dir)).rejects.toThrow(/contains a link \(escape\)/);
    expect(fs.existsSync(path.join(dir, "escape"))).toBe(false);
    expect(fs.readdirSync(path.join(tmp, "bad")).filter((f) => f.endsWith(".zip"))).toEqual([]); // temp zip removed
  });
});
