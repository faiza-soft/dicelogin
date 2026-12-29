import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DICT, mt, setMainLang } from "./i18n";

/** every mt("…") the main process uses */
const used = () => {
  const keys = new Set<string>();
  for (const f of fs.readdirSync(__dirname).filter((n) => n.endsWith(".ts") && !n.endsWith(".test.ts"))) {
    const code = fs.readFileSync(path.join(__dirname, f), "utf8");
    for (const m of code.matchAll(/\bmt\(\s*"((?:[^"\\]|\\.)*)"/g)) keys.add(JSON.parse(`"${m[1]}"`));
  }
  return keys;
};
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

describe("main process translations", () => {
  const keys = used();
  for (const [lang, dict] of Object.entries(DICT)) {
    it(`${lang} has every dialog text, nothing extra, and keeps every {value}`, () => {
      expect([...keys].filter((k) => !(k in dict))).toEqual([]);
      expect(Object.keys(dict).filter((k) => !keys.has(k))).toEqual([]);
      expect(Object.entries(dict).filter(([k, v]) => holes(k) !== holes(v))).toEqual([]);
    });
  }

  it("follows the language the window sends", () => {
    expect(mt("Choose {exe}", { exe: "chrome.exe" })).toBe("Choose chrome.exe");
    setMainLang("ru");
    expect(mt("Choose {exe}", { exe: "chrome.exe" })).toBe("Выберите chrome.exe");
    setMainLang("xx");
    expect(mt("Save cookies")).toBe("Сохранить cookie");
    setMainLang("en");
    expect(mt("Save cookies")).toBe("Save cookies");
  });
});
