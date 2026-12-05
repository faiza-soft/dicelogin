import "server-only";
import { createHighlighterCoreSync } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import bash from "shiki/langs/bash.mjs";
import csharp from "shiki/langs/csharp.mjs";
import go from "shiki/langs/go.mjs";
import http from "shiki/langs/http.mjs";
import javascript from "shiki/langs/javascript.mjs";
import json from "shiki/langs/json.mjs";
import php from "shiki/langs/php.mjs";
import python from "shiki/langs/python.mjs";
import typescript from "shiki/langs/typescript.mjs";
import darkTheme from "shiki/themes/github-dark-default.mjs";
import lightTheme from "shiki/themes/github-light-default.mjs";

// Code colours for the website, made on the server at build time — no highlighting code is sent to the browser.
// Both themes are written into each token (--shiki-light / --shiki-dark); globals.css picks one by the site theme.

const highlighter = createHighlighterCoreSync({
  themes: [lightTheme, darkTheme],
  langs: [bash, csharp, go, http, javascript, json, php, python, typescript],
  engine: createJavaScriptRegexEngine(),
});

const ALIASES: Record<string, string> = {
  sh: "bash",
  shell: "bash",
  curl: "bash",
  js: "javascript",
  node: "javascript",
  mjs: "javascript",
  ts: "typescript",
  py: "python",
  cs: "csharp",
  "c#": "csharp",
  golang: "go",
};

const loaded = new Set(highlighter.getLoadedLanguages());

/** The <pre> for `code` with coloured tokens; plain text when the language is unknown or empty */
export function highlight(code: string, lang: string): string {
  const id = ALIASES[lang.toLowerCase()] ?? lang.toLowerCase();
  return highlighter.codeToHtml(code, {
    lang: loaded.has(id) ? id : "text",
    themes: { light: "github-light-default", dark: "github-dark-default" },
    defaultColor: false,
  });
}
