import { describe, expect, it } from "vitest";
import { inline, parseMarkdown, slugify } from "./markdown";

describe("markdown", () => {
  it("reads front matter", () => {
    const { meta, html } = parseMarkdown("---\ntitle: Hello\ndate: 2026-11-30\n---\nBody text");
    expect(meta).toEqual({ title: "Hello", date: "2026-11-30" });
    expect(html).toBe("<p>Body text</p>");
  });

  it("escapes HTML so content can't inject markup", () => {
    const { html } = parseMarkdown("<script>alert(1)</script>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("only allows safe link targets", () => {
    expect(inline("[x](javascript:alert(1))")).toContain('href="#"');
    expect(inline("[x](/docs)")).toContain('href="/docs"');
    expect(inline("[x](https://a.com)")).toContain('rel="noopener noreferrer"');
  });

  it("collects headings with unique ids", () => {
    const { headings, html } = parseMarkdown("## Setup\ntext\n## Setup\n### Proxy & more");
    expect(headings.map((h) => h.id)).toEqual(["setup", "setup-1", "proxy-more"]);
    expect(html).toContain('<h2 id="setup">');
  });

  it("renders lists, code, tables and notes", () => {
    const { html } = parseMarkdown(
      "- one\n- **two**\n\n1. a\n2. b\n\n```js\nconst a = 1 < 2;\n```\n\n| A | B |\n|---|---|\n| 1 | `x` |\n\n> Note here",
    );
    expect(html).toContain("<ul><li>one</li><li><strong>two</strong></li></ul>");
    expect(html).toContain("<ol><li>a</li><li>b</li></ol>");
    expect(html).toContain('<pre data-lang="js"><code>const a = 1 &lt; 2;</code></pre>');
    expect(html).toContain("<td><code>x</code></td>");
    expect(html).toContain("<blockquote>Note here</blockquote>");
  });

  it("keeps markdown inside inline code literal", () => {
    expect(inline("`**not bold**`")).toBe("<code>**not bold**</code>");
  });

  it("slugifies", () => {
    expect(slugify("Local API: Getting started!")).toBe("local-api-getting-started");
  });
});
