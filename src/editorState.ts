// Persistence for the gallery's code editor: the selected language and any
// hand-edited code per language are kept in localStorage so they survive reloads
// (SPEC §9). The bars-vs-code view itself lives in the URL path (see state.ts).
import { signal } from "@preact/signals";

const store: Storage | null = (() => {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
})();

function read(key: string, fallback: string): string {
  try {
    return store?.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: string): void {
  try {
    store?.setItem(key, value);
  } catch {
    /* private mode / quota — persistence is best-effort */
  }
}

const LANG_KEY = "cr.lang";
const codeKey = (lang: string): string => `cr.code.${lang}`;

export const codeLang = signal<string>(read(LANG_KEY, "typescript"));

/** True while the user is editing / has the language menu open — pauses rotation. */
export const editorBusy = signal(false);

export function setCodeLang(lang: string): void {
  codeLang.value = lang;
  write(LANG_KEY, lang);
}

/** A hand-edited override for a language, or "" to fall back to the sample. */
export function loadCode(lang: string): string {
  return read(codeKey(lang), "");
}

export function saveCode(lang: string, code: string): void {
  write(codeKey(lang), code);
}

export function clearCode(lang: string): void {
  try {
    store?.removeItem(codeKey(lang));
  } catch {
    /* ignore */
  }
}
