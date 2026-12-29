import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { OTHER_LOCALES } from "@/i18n/config";
import { parseMarkdown } from "./markdown";

// The docs and the blog in the website's other languages: content/<kind>/<lang>/<slug>.md, one for every English file.
// A translation keeps the code, the commands, the links and the shape of the English page.

const ROOT = path.join(__dirname, "..", "..", "content");
const KINDS = ["docs", "blog"] as const;

const read = (file: string) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const meta = (src: string) => Object.fromEntries([...(src.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "").matchAll(/^(\w+):\s*(.*)$/gm)].map((m) => [m[1], m[2]]));
const body = (src: string) => src.replace(/^---\n[\s\S]*?\n---\n?/, "");
const code = (src: string) => [...body(src).matchAll(/```[\s\S]*?```/g)].map((m) => m[0]);
const headings = (src: string) => body(src).replace(/```[\s\S]*?```/g, "").match(/^#{2,4} /gm)?.join("") ?? "";
const links = (src: string) => [...body(src).replace(/```[\s\S]*?```/g, "").matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).sort();
const tables = (src: string) => body(src).replace(/```[\s\S]*?```/g, "").match(/^\|.*\|$/gm)?.length ?? 0;

describe("translated docs and blog", () => {
  for (const kind of KINDS) {
    const english = fs.readdirSync(path.join(ROOT, kind)).filter((f) => f.endsWith(".md"));
    for (const lang of OTHER_LOCALES) {
      it(`${kind} in ${lang}: every page, nothing extra, same code, links, headings and tables`, () => {
        const dir = path.join(ROOT, kind, lang);
        const have = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".md")) : [];
        expect({ missing: english.filter((f) => !have.includes(f)), extra: have.filter((f) => !english.includes(f)) }).toEqual({ missing: [], extra: [] });
        for (const f of english) {
          const en = read(path.join(ROOT, kind, f));
          const tr = read(path.join(dir, f));
          const [a, b] = [meta(en), meta(tr)];
          expect(b.title, `${f}: title`).toBeTruthy();
          expect(b.description, `${f}: description`).toBeTruthy();
          if (a.section) expect(b.section, `${f}: section`).toBeTruthy();
          expect(b.order, `${f}: order`).toBe(a.order);
          expect(code(tr), `${f}: code blocks`).toEqual(code(en));
          expect(links(tr), `${f}: links`).toEqual(links(en));
          expect(headings(tr), `${f}: headings`).toBe(headings(en));
          expect(tables(tr), `${f}: table rows`).toBe(tables(en));
        }
      });
    }
  }

  it("a link to a part of a docs page finds that part, in every language", () => {
    for (const lang of ["en", ...OTHER_LOCALES]) {
      const dir = path.join(ROOT, "docs", lang === "en" ? "" : lang);
      for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".md"))) {
        for (const m of read(path.join(dir, f)).matchAll(/\]\(\/docs\/([a-z0-9-]+)#([^)\s]+)\)/g)) {
          const ids = parseMarkdown(read(path.join(dir, `${m[1]}.md`))).headings.map((h) => h.id);
          expect(ids, `${lang}/${f} → ${m[1]}#${m[2]}`).toContain(m[2]);
        }
      }
    }
  });

  it("every docs section has one name per language", () => {
    for (const lang of OTHER_LOCALES) {
      const names = new Map<string, Set<string>>();
      for (const f of fs.readdirSync(path.join(ROOT, "docs")).filter((x) => x.endsWith(".md"))) {
        const file = path.join(ROOT, "docs", lang, f);
        if (!fs.existsSync(file)) continue;
        const section = meta(read(path.join(ROOT, "docs", f))).section;
        names.set(section, (names.get(section) ?? new Set()).add(meta(read(file)).section));
      }
      for (const [section, set] of names) expect([...set], `${lang}: ${section}`).toHaveLength(1);
    }
  });
});
