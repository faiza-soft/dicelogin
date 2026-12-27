import { describe, expect, it } from "vitest";
import zlib from "zlib";
import { parseDelimited, readSheetFile, readXlsx } from "./spreadsheet";

/** A minimal zip (deflated entries) — what Excel writes, without the parts we don't read */
const zip = (files: Record<string, string>) => {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, "utf8");
    const data = zlib.deflateRawSync(raw);
    const nameBuf = Buffer.from(name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, data);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
};

describe("spreadsheet files", () => {
  it("CSV with quotes, commas and line breaks inside a cell", () => {
    const rows = parseDelimited('\uFEFFName,Notes,Proxy\r\nA,"one, two",1.2.3.4:80\r\n"B ""x""","line1\nline2",\r\n\r\n');
    expect(rows).toEqual([
      ["Name", "Notes", "Proxy"],
      ["A", "one, two", "1.2.3.4:80"],
      ['B "x"', "line1\nline2", ""],
    ]);
  });

  it("tab- and semicolon-separated text", () => {
    expect(parseDelimited("name\tproxy\nA\t1.2.3.4:80:u:p")).toEqual([["name", "proxy"], ["A", "1.2.3.4:80:u:p"]]);
    expect(parseDelimited("name;notes\nA;x, y")).toEqual([["name", "notes"], ["A", "x, y"]]);
  });

  it("Excel: shared and inline strings, numbers, gaps, and the first sheet by the workbook's order", () => {
    const xlsx = zip({
      "xl/workbook.xml": '<workbook><sheets><sheet name="Profiles" sheetId="1" r:id="rId7"/></sheets></workbook>',
      "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId7" Type="x" Target="worksheets/sheet2.xml"/></Relationships>',
      "xl/sharedStrings.xml": '<sst><si><t>Name</t></si><si><r><t>Pro</t></r><r><t xml:space="preserve">xy</t></r></si><si><t>A &amp; B</t></si></sst>',
      "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>wrong sheet</t></is></c></row></sheetData></worksheet>',
      "xl/worksheets/sheet2.xml":
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
        '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" s="1"/><c r="C2"><v>8080</v></c></row>' +
        '<row r="3"><c r="A3" t="inlineStr"><is><t>Café</t></is></c></row></sheetData></worksheet>',
    });
    expect(readXlsx(xlsx)).toEqual([["Name", "", "Proxy"], ["A & B", "", "8080"], ["Café"]]);
    expect(readSheetFile("list.XLSX", xlsx)[0][0]).toBe("Name");
    // some writers put a namespace prefix on every tag
    const prefixed = zip({
      "xl/worksheets/sheet1.xml": '<x:worksheet><x:sheetData><x:row r="1"><x:c r="B1" t="inlineStr"><x:is><x:t>proxy</x:t></x:is></x:c><x:c r="C1"><x:v>1</x:v></x:c></x:row></x:sheetData></x:worksheet>',
    });
    expect(readXlsx(prefixed)).toEqual([["", "proxy", "1"]]);
  });

  it("says what to do with an old .xls or a file that isn't a workbook", () => {
    expect(() => readSheetFile("a.xls", Buffer.from("x"))).toThrow(/\.xlsx or CSV/);
    expect(() => readXlsx(Buffer.from("not a zip at all, just some text to make it long enough"))).toThrow(/Excel/);
  });
});
