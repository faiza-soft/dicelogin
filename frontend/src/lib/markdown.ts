// Small Markdown → HTML for our own content files (docs, blog, changelog, legal).
// Supports: front matter, # headings (with ids), paragraphs, - / 1. lists, ``` code,
// > notes, | tables |, ---, `code`, **bold**, *italic*, [links](url).
// Code: ```lang [Label] (the label is optional). Fences between `::: code-group` and `:::` become
// one block with a tab for each — the same example in several languages.
// Everything is HTML-escaped first, so content can't inject markup.

export type Heading = { id: string; text: string; level: 2 | 3 };
export type Parsed = { meta: Record<string, string>; html: string; headings: Heading[] };
export type Options = {
  /** coloured <pre> for a code block (lib/highlight, on the server); plain when left out */
  highlight?: (code: string, lang: string) => string;
};

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z]+;/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");

const safeHref = (url: string) => (/^(https?:\/\/|\/|#|mailto:)/i.test(url) ? url : "#");

/** inline: already-escaped text in, HTML out */
export const inline = (text: string) => {
  const codes: string[] = [];
  let out = escape(text).replace(/`([^`]+)`/g, (_, c: string) => {
    codes.push(`<code>${c}</code>`);
    return `\u0000${codes.length - 1}\u0000`;
  });
  out = out
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    // ![alt](picture) — only https:// or site paths; anything else keeps just the alt text
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt: string, url: string) => {
      const src = url.replace(/&amp;/g, "&");
      return /^(https?:\/\/|\/(?!\/))/i.test(src) ? `<img src="${escape(src)}" alt="${alt}" loading="lazy">` : alt;
    })
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
      const href = safeHref(url.replace(/&amp;/g, "&"));
      const external = /^https?:\/\//i.test(href);
      return `<a href="${escape(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>`;
    });
  return out.replace(/\u0000(\d+)\u0000/g, (_, i: string) => codes[Number(i)]);
};

const parseFrontMatter = (src: string) => {
  const meta: Record<string, string> = {};
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(src);
  if (!m) return { meta, body: src };
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
  return { meta, body: src.slice(m[0].length) };
};

const splitRow = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());

const LANG_LABELS: Record<string, string> = {
  bash: "Shell",
  sh: "Shell",
  shell: "Shell",
  curl: "cURL",
  js: "JavaScript",
  javascript: "JavaScript",
  node: "Node.js",
  ts: "TypeScript",
  typescript: "TypeScript",
  py: "Python",
  python: "Python",
  json: "JSON",
  php: "PHP",
  go: "Go",
  cs: "C#",
  csharp: "C#",
  http: "HTTP",
};

type Fence = { lang: string; label: string; code: string };

/** "js [Node.js]" → lang js, label Node.js; the label defaults to the language's name */
const parseInfo = (info: string) => {
  const m = /^([^\s[]*)\s*(?:\[([^\]]+)\])?/.exec(info.trim());
  const lang = m?.[1] ?? "";
  return { lang, label: m?.[2]?.trim() || LANG_LABELS[lang.toLowerCase()] || "" };
};

/** the same key for "Node.js" in every group, so choosing a language switches every block on the page */
const tabKey = (label: string) => slugify(label.replace(/\./g, "")) || "code";

const COPY_ICONS =
  '<svg class="icon-copy" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>' +
  '<svg class="icon-done" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const copyButton = `<button type="button" class="code-copy" data-copy aria-label="Copy code" title="Copy">${COPY_ICONS}</button>`;

export function parseMarkdown(src: string, options: Options = {}): Parsed {
  const { meta, body } = parseFrontMatter(src);
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  const headings: Heading[] = [];
  const usedIds = new Map<string, number>();
  let para: string[] = [];
  // the line being read — the code helpers below move it past a fence
  let i = 0;

  const flush = () => {
    if (para.length) html.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
  };

  const uniqueId = (text: string) => {
    const base = slugify(text) || "section";
    const n = usedIds.get(base) ?? 0;
    usedIds.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };

  /** reads the fence that starts at lines[i]; leaves i on its closing ``` */
  const readFence = (): Fence => {
    const { lang, label } = parseInfo(lines[i].replace(/^```/, ""));
    const code: string[] = [];
    while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
    return { lang, label, code: code.join("\n") };
  };

  const pre = (f: Fence) =>
    options.highlight
      ? options.highlight(f.code, f.lang)
      : `<pre${f.lang ? ` data-lang="${escape(f.lang)}"` : ""}><code>${escape(f.code)}</code></pre>`;

  let groups = 0;
  const codeGroup = (fences: Fence[]) => {
    const g = ++groups;
    const items = fences.map((f, n) => ({ f, n, label: f.label || f.lang || `Example ${n + 1}` }));
    const tabs = items
      .map(
        ({ n, label }) =>
          `<button type="button" role="tab" id="code-${g}-${n}-tab" aria-controls="code-${g}-${n}" aria-selected="${n === 0}" tabindex="${n === 0 ? 0 : -1}" data-key="${tabKey(label)}">${escape(label)}</button>`,
      )
      .join("");
    const panels = items
      .map(
        ({ f, n, label }) =>
          `<div class="code-panel" role="tabpanel" id="code-${g}-${n}" aria-labelledby="code-${g}-${n}-tab" data-key="${tabKey(label)}"${n ? " hidden" : ""}>${pre(f)}</div>`,
      )
      .join("");
    return `<div class="code-block" data-code-group><div class="code-head"><div class="code-tabs" role="tablist" aria-label="Language">${tabs}</div>${copyButton}</div>${panels}</div>`;
  };

  for (i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (/^:::\s*code-group\s*$/.test(line)) {
      flush();
      const fences: Fence[] = [];
      while (++i < lines.length && !/^:::\s*$/.test(lines[i])) {
        if (/^```/.test(lines[i])) fences.push(readFence());
      }
      if (fences.length) html.push(codeGroup(fences));
      continue;
    }

    if (/^```/.test(line)) {
      flush();
      const fence = readFence();
      html.push(
        fence.label
          ? `<div class="code-block"><div class="code-head"><span class="code-title">${escape(fence.label)}</span>${copyButton}</div>${pre(fence)}</div>`
          : `<div class="code-block code-plain">${copyButton}${pre(fence)}</div>`,
      );
      continue;
    }

    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      const level = h[1].length;
      // "## Heading {#id}" keeps a set id, so a translated page answers the English page's links
      const set = /^(.*?)\s*\{#([a-z0-9-]+)\}$/.exec(h[2].trim());
      const text = set ? set[1] : h[2].trim();
      const id = set ? uniqueId(set[2]) : uniqueId(text);
      if (level === 2 || level === 3) headings.push({ id, text, level });
      html.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      continue;
    }

    if (/^---+\s*$/.test(line)) {
      flush();
      html.push("<hr />");
      continue;
    }

    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      flush();
      const ordered = /^\s*\d+\./.test(line);
      // a list that goes on after a code block keeps its numbers: "3. …" starts at 3
      const start = ordered ? Number(/^\s*(\d+)/.exec(line)![1]) : 1;
      const re = ordered ? /^\s*\d+\.\s+(.*)$/ : /^\s*[-*]\s+(.*)$/;
      const items: string[] = [];
      while (i < lines.length && re.test(lines[i])) {
        let item = re.exec(lines[i])![1];
        // indented continuation lines
        while (i + 1 < lines.length && /^\s{2,}\S/.test(lines[i + 1]) && !re.test(lines[i + 1])) item += ` ${lines[++i].trim()}`;
        items.push(`<li>${inline(item)}</li>`);
        i++;
      }
      i--;
      html.push(ordered ? `<ol${start !== 1 ? ` start="${start}"` : ""}>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
      continue;
    }

    if (/^>\s?/.test(line)) {
      flush();
      const quote: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ""));
      i--;
      html.push(`<blockquote>${inline(quote.join(" "))}</blockquote>`);
      continue;
    }

    if (/^\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      flush();
      const head = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) rows.push(splitRow(lines[i++]));
      i--;
      html.push(
        `<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`,
      );
      continue;
    }

    if (!line.trim()) {
      flush();
      continue;
    }
    para.push(line.trim());
  }
  flush();

  return { meta, html: html.join("\n"), headings };
}
