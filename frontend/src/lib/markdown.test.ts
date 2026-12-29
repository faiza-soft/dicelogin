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
    expect(html).toContain('<pre data-lang="js"><code>const a = 1 &lt; 2;</code></pre></div>');
    expect(html).toContain("<td><code>x</code></td>");
    expect(html).toContain("<blockquote>Note here</blockquote>");
  });

  it("gives a code block a header with its language, or a label, and a copy button", () => {
    const { html } = parseMarkdown("```python [Selenium]\nx = 1\n```\n\n```js\ny\n```\n\n```\nplain\n```");
    expect(html).toContain('<span class="code-title">Selenium</span>');
    expect(html).toContain('<span class="code-title">JavaScript</span>');
    expect(html).toContain('<div class="code-block code-plain"><button type="button" class="code-copy" data-copy');
    expect(html.match(/data-copy/g)).toHaveLength(3);
  });

  it("turns a code group into tabs with the first one shown", () => {
    const { html } = parseMarkdown(
      "Text\n\n::: code-group\n\n```bash [cURL]\ncurl x\n```\n\n```js [Node.js]\nfetch(x)\n```\n\n:::\n\nAfter",
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-selected="true" tabindex="0" data-key="curl">cURL</button>');
    expect(html).toContain('aria-selected="false" tabindex="-1" data-key="nodejs">Node.js</button>');
    expect(html).toContain('role="tabpanel" id="code-1-1" aria-labelledby="code-1-1-tab" data-key="nodejs" hidden>');
    expect(html).toContain("<p>After</p>");
  });

  it("keeps a list's numbers when it goes on after a code block", () => {
    const { html } = parseMarkdown("1. a\n2. b\n\n```\nx\n```\n\n3. c");
    expect(html).toContain("<ol><li>a</li><li>b</li></ol>");
    expect(html).toContain('<ol start="3"><li>c</li></ol>');
  });

  it("uses the highlighter it is given, and escapes a label", () => {
    const { html } = parseMarkdown("```js [<b>]\nconst a\n```", { highlight: (c, l) => `<pre class="hl">${l}:${c}</pre>` });
    expect(html).toContain('<pre class="hl">js:const a</pre>');
    expect(html).toContain("&lt;b&gt;");
  });

  it("keeps markdown inside inline code literal", () => {
    expect(inline("`**not bold**`")).toBe("<code>**not bold**</code>");
  });

  it("slugifies", () => {
    expect(slugify("Local API: Getting started!")).toBe("local-api-getting-started");
    expect(slugify("Быстрый старт")).toBe("быстрый-старт");
  });

  it("keeps a heading's set id", () => {
    const { html, headings } = parseMarkdown("## PIN-код профиля {#profile-pin}");
    expect(html).toContain('<h2 id="profile-pin">PIN-код профиля</h2>');
    expect(headings).toEqual([{ id: "profile-pin", text: "PIN-код профиля", level: 2 }]);
  });

  it("renders pictures from safe addresses only", () => {
    expect(inline("![A chart](https://api.example.com/api/public/media/abc)")).toBe(
      '<img src="https://api.example.com/api/public/media/abc" alt="A chart" loading="lazy">',
    );
    expect(inline("![x](/images/a.jpg)")).toContain('src="/images/a.jpg"');
    expect(inline("![bad](javascript:alert(1))")).not.toContain("<img");
    expect(inline("![bad](//evil.example/x.png)")).not.toContain("<img");
    expect(inline('![" onerror="x](/a.png)')).toContain('alt="&quot; onerror=&quot;x"');
  });
});
