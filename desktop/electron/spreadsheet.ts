// Reading a profile list from another tool (AdsPower, Dolphin Anty, GoLogin, Multilogin…): a CSV / TSV / TXT
// file or an Excel .xlsx workbook → rows of text (the first sheet only). No extra packages: an .xlsx is a zip
// of XML files, and Node's zlib unpacks its parts.
import zlib from "zlib";

const MAX_ROWS = 5000;

/** CSV or TSV text → rows. Quotes ("a, b" and "say ""hi""") and line breaks inside quotes are kept. */
export const parseDelimited = (input: string): string[][] => {
  const text = input.replace(/^\uFEFF/, "");
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const counts = { "\t": 0, ",": 0, ";": 0 } as Record<string, number>;
  for (const ch of firstLine) if (ch in counts) counts[ch]++;
  const sep = counts["\t"] ? "\t" : counts[";"] > counts[","] ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      if (rows.length > MAX_ROWS) break;
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
};

/** The files of a zip (stored or deflated), by name */
const unzip = (buf: Buffer): Map<string, Buffer> => {
  // the end-of-central-directory record is in the last 64 KB
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("This doesn't look like an Excel (.xlsx) file.");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = new Map<string, Buffer>();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (!/^xl\/(sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(name)) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    if (method === 0) files.set(name, data);
    else if (method === 8) files.set(name, zlib.inflateRawSync(data, { maxOutputLength: 200 * 1024 * 1024 }));
  }
  return files;
};

const unescapeXml = (s: string) =>
  s.replace(/&(lt|gt|quot|apos|amp|#x[0-9a-f]+|#\d+);/gi, (_, e: string) =>
    e[0] === "#"
      ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
      : ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" } as Record<string, string>)[e.toLowerCase()],
  );

/** All the <t> text in a piece of XML (a shared string can be split into formatted runs) */
const textOf = (xml: string) => [...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => unescapeXml(m[1])).join("");

/** "B" → 1, "AA" → 26 */
const columnIndex = (ref: string) => [...ref.replace(/\d+$/, "")].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

/** The first sheet of an .xlsx workbook → rows */
export const readXlsx = (buf: Buffer): string[][] => {
  const files = unzip(buf);
  const shared = [...(files.get("xl/sharedStrings.xml")?.toString("utf8") ?? "").matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) =>
    textOf(m[1]),
  );
  // the first sheet in the workbook's order (its file isn't always sheet1.xml)
  let sheetPath = "xl/worksheets/sheet1.xml";
  const firstSheet = files.get("xl/workbook.xml")?.toString("utf8").match(/<(?:\w+:)?sheet\b[^>]*\br:id="([^"]+)"/);
  const rels = files.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "";
  if (firstSheet) {
    const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${firstSheet[1]}"`));
    const target = rel?.match(/Target="([^"]+)"/)?.[1];
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  }
  const sheet = files.get(sheetPath) ?? [...files.entries()].find(([n]) => n.startsWith("xl/worksheets/"))?.[1];
  if (!sheet) throw new Error("The workbook has no sheet.");

  const rows: string[][] = [];
  for (const [, rowXml] of sheet.toString("utf8").matchAll(/<(?:\w+:)?row\b[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
    const row: string[] = [];
    for (const m of rowXml.matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const attrs = m[1];
      const body = m[2] ?? "";
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
      const type = attrs.match(/\bt="(\w+)"/)?.[1];
      const v = body.match(/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1];
      const value =
        type === "s" ? shared[Number(v)] ?? "" : type === "inlineStr" ? textOf(body) : v !== undefined ? unescapeXml(v) : "";
      const at = ref ? columnIndex(ref) : row.length;
      while (row.length < at) row.push("");
      row[at] = value;
    }
    if (row.some((c) => c.trim() !== "")) rows.push(row);
    if (rows.length > MAX_ROWS) break;
  }
  return rows;
};

/** A file's bytes → rows, by its extension */
export const readSheetFile = (name: string, buf: Buffer): string[][] => {
  if (/\.xlsx$/i.test(name)) return readXlsx(buf);
  if (/\.xls$/i.test(name)) throw new Error("Old Excel files (.xls) can't be read. In Excel, save it as .xlsx or CSV.");
  return parseDelimited(buf.toString("utf8"));
};
