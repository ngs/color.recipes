// The gallery's code-editor view: a live, editable preview of the scheme applied
// to sample code (SPEC §9). A transparent <textarea> sits over a syntax-colored
// <pre> (highlighted by highlight.js); editing re-highlights. The scheme's syntax
// roles are exposed as CSS variables that the `hljs-*` classes read, so colors
// ease when the scheme rotates. The chosen language and any hand-edited code
// persist in localStorage; the bars-vs-code view lives in the URL path.
import type { JSX } from "preact";
import { useState, useEffect, useMemo, useRef } from "preact/hooks";
import type { IndexedScheme } from "./types.ts";
import { syntaxColors } from "./roles.ts";
import { LANGUAGES, sampleFor } from "./languages.ts";
import { codeLang, setCodeLang, loadCode, saveCode, clearCode, editorBusy } from "./editorState.ts";
import { Icon, ICONS } from "./icons.tsx";

type Highlighter = (code: string, langId: string) => string;
const escapeHtml = (c: string): string => c.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// The language menu is listed alphabetically (data order is kept for defaults).
const SORTED_LANGUAGES = [...LANGUAGES].sort((a, b) =>
  a.label.toLowerCase().localeCompare(b.label.toLowerCase()),
);

export function CodeEditor({ scheme }: { scheme: IndexedScheme }) {
  const lang = codeLang.value;
  const [code, setCode] = useState<string>(() => loadCode(lang) || sampleFor(lang));
  const [focused, setFocused] = useState(false);
  const [typing, setTyping] = useState(false);
  const [hl, setHl] = useState<Highlighter | null>(null);
  const typingTimer = useRef<number | undefined>(undefined);
  const saveTimer = useRef<number | undefined>(undefined);
  const preRef = useRef<HTMLPreElement>(null);

  // Load the heavy highlight.js grammars only when the code view is used.
  useEffect(() => {
    let alive = true;
    void import("./highlight.ts").then((m) => {
      if (alive) setHl(() => m.highlight);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Reload the code when the language changes (override, else the sample).
  useEffect(() => {
    setCode(loadCode(lang) || sampleFor(lang));
  }, [lang]);

  // Pause auto-rotation while editing or with the language menu focused.
  useEffect(() => {
    editorBusy.value = focused || typing;
  }, [focused, typing]);
  useEffect(() => () => void (editorBusy.value = false), []);

  // Clear the debounce timers on unmount so a pending timeout can't fire after
  // the code view is torn down (stale setTyping / unexpected storage write).
  useEffect(
    () => () => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (saveTimer.current) clearTimeout(saveTimer.current);
    },
    [],
  );

  const s = syntaxColors(scheme.roles);
  // A trailing newline keeps the highlight layer as tall as the textarea. Until
  // the grammars finish loading, show escaped plain text.
  const html = useMemo(() => (hl ? hl(code, lang) : escapeHtml(code)) + "\n", [hl, code, lang]);
  const isSample = code === sampleFor(lang);

  const onInput = (e: JSX.TargetedEvent<HTMLTextAreaElement>): void => {
    const v = (e.target as HTMLTextAreaElement).value;
    setCode(v);
    // Debounced pause + persist (SPEC: onchange debounce).
    setTyping(true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => setTyping(false), 1000);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      if (v === sampleFor(lang)) clearCode(lang);
      else saveCode(lang, v);
    }, 500);
  };

  const reset = (): void => {
    clearCode(lang);
    setCode(sampleFor(lang));
  };

  // Keep the highlight layer scroll-aligned with the textarea.
  const onScroll = (e: JSX.TargetedEvent<HTMLTextAreaElement>): void => {
    const ta = e.target as HTMLTextAreaElement;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
  };

  const vars = {
    "--ed-bg": scheme.roles.background,
    "--ed-fg": scheme.roles.foreground,
    "--ed-gutter": s.comment,
    "--sx-comment": s.comment,
    "--sx-keyword": s.keyword,
    "--sx-string": s.string,
    "--sx-number": s.number,
    "--sx-func": s.func,
    "--sx-type": s.type,
    "--sx-constant": s.constant,
    "--sx-variable": s.variable,
    "--sx-operator": s.operator,
    "--sx-property": s.property,
  } as JSX.CSSProperties;

  return (
    <div class="code-editor" style={vars}>
      <div class="code-toolbar">
        <div class="select-wrap">
          <select
            class="code-lang"
            aria-label="Language"
            value={lang}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => setCodeLang((e.target as HTMLSelectElement).value)}
          >
            {SORTED_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          <Icon def={ICONS.chevronDown} class="select-chevron" />
        </div>
        {!isSample && (
          <button type="button" class="code-reset" onClick={reset} data-tooltip="Reset to sample">
            <Icon def={ICONS.rotate} /> Reset
          </button>
        )}
      </div>
      <div class="code-scroll">
        <pre class="code-pre" ref={preRef} aria-hidden="true">
          <code class="hljs" dangerouslySetInnerHTML={{ __html: html }} />
        </pre>
        <textarea
          class="code-input"
          value={code}
          spellcheck={false}
          autocapitalize="off"
          autocomplete="off"
          autocorrect="off"
          wrap="off"
          onInput={onInput}
          onScroll={onScroll}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </div>
    </div>
  );
}
