// highlight.js grammars for the code-editor preview. This module is imported
// DYNAMICALLY by CodeEditor (only when the code view opens) so the ~24 kB gzip of
// core + grammars stays out of the initial bundle. It emits `hljs-*` class spans;
// the editor maps those classes to the current scheme's syntax roles via CSS
// variables, so the preview matches the downloaded editor themes.
import hljs from "highlight.js/lib/core";
import typescript from "highlight.js/lib/languages/typescript";
import javascript from "highlight.js/lib/languages/javascript";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import perl from "highlight.js/lib/languages/perl";
import rust from "highlight.js/lib/languages/rust";
import go from "highlight.js/lib/languages/go";
import c from "highlight.js/lib/languages/c";
import swift from "highlight.js/lib/languages/swift";
import css from "highlight.js/lib/languages/css";
import xml from "highlight.js/lib/languages/xml";
import json from "highlight.js/lib/languages/json";
import bash from "highlight.js/lib/languages/bash";

hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("python", python);
hljs.registerLanguage("ruby", ruby);
hljs.registerLanguage("perl", perl);
hljs.registerLanguage("rust", rust);
hljs.registerLanguage("go", go);
hljs.registerLanguage("c", c);
hljs.registerLanguage("swift", swift);
hljs.registerLanguage("css", css);
hljs.registerLanguage("xml", xml); // also registers the `html` alias
hljs.registerLanguage("json", json);
hljs.registerLanguage("bash", bash);

// Our language ids that differ from highlight.js's registered names.
const HLJS_ALIAS: Record<string, string> = { html: "xml" };

/** Highlight `code` for the given language into HTML (`hljs-*` class spans). */
export function highlight(code: string, langId: string): string {
  const language = HLJS_ALIAS[langId] ?? langId;
  try {
    return hljs.highlight(code, { language, ignoreIllegals: true }).value;
  } catch {
    // Unknown/unsupported language — render escaped plain text.
    return escapeHtml(code);
  }
}

export function escapeHtml(code: string): string {
  return code.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
