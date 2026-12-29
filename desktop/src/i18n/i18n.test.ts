import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { translate, translateCount } from "./t";
import ru from "./dict/ru";
import zh from "./dict/zh";
import vi from "./dict/vi";
import pt from "./dict/pt";
import es from "./dict/es";
import type { Dict, Entry } from "./types";

const DICTS: Record<string, Dict> = { ru, zh, vi, pt, es };
const SRC = path.resolve(__dirname, "..");

/** every source file but the dictionaries and tests */
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return p.includes(`i18n${path.sep}dict`) ? [] : files(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });

const STR = String.raw`"((?:[^"\\]|\\.)*)"`;
/** the English keys the code uses: tr("…") and the plural of trn(n, "…", "…") */
const used = () => {
  const keys = new Map<string, string>();
  for (const f of files(SRC)) {
    const code = fs.readFileSync(f, "utf8");
    const rel = path.relative(SRC, f);
    for (const m of code.matchAll(new RegExp(String.raw`\btr\(\s*${STR}`, "g"))) keys.set(JSON.parse(`"${m[1]}"`), rel);
    for (const m of code.matchAll(new RegExp(String.raw`\btrn\(\s*[^,]+,\s*${STR}\s*,\s*${STR}`, "g"))) keys.set(JSON.parse(`"${m[2]}"`), rel);
  }
  return keys;
};

const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const texts = (e: Entry) => (typeof e === "string" ? [e] : Object.values(e).filter((x): x is string => !!x));

describe("desktop translations", () => {
  const keys = used();

  it("finds the app's text", () => {
    expect(keys.size).toBeGreaterThan(0);
  });

  for (const [lang, dict] of Object.entries(DICTS)) {
    it(`${lang} has every text the app shows, and nothing it doesn't`, () => {
      const missing = [...keys.keys()].filter((k) => !(k in dict)).map((k) => `${keys.get(k)}: ${k}`);
      const unused = Object.keys(dict).filter((k) => !keys.has(k));
      expect({ missing, unused }).toEqual({ missing: [], unused: [] });
    });

    it(`${lang} keeps every {value}`, () => {
      const wrong = Object.entries(dict).flatMap(([k, e]) => texts(e).filter((s) => holes(s) !== holes(k)).map((s) => `${k} → ${s}`));
      expect(wrong).toEqual([]);
    });
  }

  it("fills values and plurals", () => {
    expect(translate("en", "Delete {name}?", { name: "A" })).toBe("Delete A?");
    expect(translateCount("en", 1, "{n} profile", "{n} profiles")).toBe("1 profile");
    expect(translateCount("en", 5, "{n} profile", "{n} profiles")).toBe("5 profiles");
    expect(translate("ru", "no such text {x}", { x: 1 })).toBe("no such text 1");
  });
});
