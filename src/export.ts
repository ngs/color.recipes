// Scheme export: download the displayed palette in various developer formats.
// Everything is generated client-side. Formats are grouped in the download menu:
// Swatches (SVG / Photoshop), Code (developer palette files), and Editor Theme
// (see editorThemes.ts). Xcode asset catalogs are emitted as a small store-only
// ZIP (no dependency).

import type { IndexedScheme } from "./types.ts";
import { hexToRgb, mix } from "./color.ts";
import { ROLE_ORDER, displayKeys, type RoleKey } from "./validate.ts";
import { EDITOR_FORMATS } from "./editorThemes.ts";

export interface ExportFormat {
  id: string;
  label: string;
  /** True for non-text archives (e.g. the .xcassets zip / .aco) — excluded from "copy". */
  binary?: boolean;
  generate(scheme: IndexedScheme): { filename: string; blob: Blob };
}

const enc = new TextEncoder();

function textBlob(text: string, mime: string): Blob {
  return new Blob([text], { type: `${mime};charset=utf-8` });
}

const camel = (slug: string): string => slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const snake = (slug: string): string => slug.replace(/-/g, "_");
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const f3 = (n: number): string => (n / 255).toFixed(3);

// Scheme names are only length-validated (SPEC §6), so treat them as untrusted
// when embedding in generated files. escXml neutralizes markup for XML/SVG text;
// commentText strips newlines and comment terminators ("*/", "--") so a name
// can't break out of (or inject past) a CSS/XML/line comment.
const escXml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const commentText = (s: string): string =>
  s.replace(/[\r\n]+/g, " ").replace(/--+/g, "-").replace(/\*\//g, "* /").trim();

const ROLE_LABELS: Record<RoleKey, string> = {
  background: "Background",
  foreground: "Foreground",
  black: "Black",
  red: "Red",
  green: "Green",
  yellow: "Yellow",
  blue: "Blue",
  purple: "Purple",
  cyan: "Cyan",
  white: "White",
};

/** The displayed palette as (role, label, hex) triples in curated display order. */
function roleSwatches(s: IndexedScheme): { role: RoleKey; label: string; hex: string }[] {
  return displayKeys(s).map((role) => ({ role, label: ROLE_LABELS[role], hex: s.roles[role] }));
}

// ---------- minimal store-only ZIP ----------
function crc32(bytes: Uint8Array): number {
  let c = ~0;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (~c) >>> 0;
}

/** Copy into a fresh ArrayBuffer-backed view (keeps Blob's BlobPart typing happy). */
function ab(src: ArrayLike<number>): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(src.length);
  out.set(src);
  return out;
}

function zipStore(files: { name: string; data: Uint8Array }[]): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const file of files) {
    const nameBytes = ab(enc.encode(file.name));
    const data = ab(file.data);
    const crc = crc32(data);

    const lhBytes = new Uint8Array(30);
    const lh = new DataView(lhBytes.buffer);
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, nameBytes.length, true);
    parts.push(lhBytes, nameBytes, data);

    const chBytes = new Uint8Array(46);
    const ch = new DataView(chBytes.buffer);
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, nameBytes.length, true);
    ch.setUint32(42, offset, true);
    central.push(chBytes, nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const eocdBytes = new Uint8Array(22);
  const eocd = new DataView(eocdBytes.buffer);
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(8, files.length, true);
  eocd.setUint16(10, files.length, true);
  eocd.setUint32(12, centralSize, true);
  eocd.setUint32(16, offset, true);
  return new Blob([...parts, ...central, eocdBytes], { type: "application/zip" });
}

// ---------- Photoshop .aco (v1 + v2, big-endian) ----------
function acoBlob(items: { hex: string; label: string }[]): Blob {
  const bytes: number[] = [];
  const u16 = (n: number): void => void bytes.push((n >> 8) & 0xff, n & 0xff);
  const u32 = (n: number): void => void bytes.push((n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff);
  const rgb = (hex: string): void => {
    const { r, g, b } = hexToRgb(hex);
    u16(0); // color space: RGB
    u16(r * 257);
    u16(g * 257);
    u16(b * 257);
    u16(0);
  };
  // Version 1 block.
  u16(1);
  u16(items.length);
  for (const it of items) rgb(it.hex);
  // Version 2 block (adds names).
  u16(2);
  u16(items.length);
  for (const it of items) {
    rgb(it.hex);
    u32(it.label.length + 1); // char count incl. null terminator
    for (let i = 0; i < it.label.length; i++) u16(it.label.charCodeAt(i));
    u16(0);
  }
  return new Blob([new Uint8Array(bytes)], { type: "application/octet-stream" });
}

// ---------- Swatches ----------
export const SWATCH_FORMATS: ExportFormat[] = [
  {
    id: "svg",
    label: "SVG swatches",
    generate: (s) => {
      const w = 120;
      const sw = roleSwatches(s);
      const total = sw.length * w;
      const rects = sw
        .map(
          ({ label, hex }, i) =>
            `  <rect x="${i * w}" y="0" width="${w}" height="120" fill="${hex}"/>\n` +
            `  <text x="${i * w + w / 2}" y="146" font-family="monospace" font-size="12" text-anchor="middle" fill="#777">${label}</text>\n` +
            `  <text x="${i * w + w / 2}" y="160" font-family="monospace" font-size="11" text-anchor="middle" fill="#999">${hex}</text>`,
        )
        .join("\n");
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="172" viewBox="0 0 ${total} 172">\n  <title>${escXml(s.name)} — color.recipes</title>\n${rects}\n</svg>\n`;
      return { filename: `${s.slug}.svg`, blob: textBlob(svg, "image/svg+xml") };
    },
  },
  {
    id: "aco",
    label: "Photoshop (.aco)",
    binary: true,
    generate: (s) => ({
      filename: `${s.slug}.aco`,
      blob: acoBlob(roleSwatches(s).map(({ label, hex }) => ({ label, hex }))),
    }),
  },
];

// ---------- Code ----------
export const CODE_FORMATS: ExportFormat[] = [
  {
    id: "json",
    label: "JSON (scheme)",
    generate: (s) => {
      const { slug: _slug, ...scheme } = s;
      return { filename: `${s.slug}.json`, blob: textBlob(JSON.stringify(scheme, null, 2) + "\n", "application/json") };
    },
  },
  {
    id: "css",
    label: "CSS variables",
    generate: (s) => {
      const lines = ROLE_ORDER.map((role) => `  --${s.slug}-${role}: ${s.roles[role]};`).join("\n");
      return {
        filename: `${s.slug}.css`,
        blob: textBlob(`:root {\n  /* ${commentText(s.name)} — color.recipes */\n${lines}\n}\n`, "text/css"),
      };
    },
  },
  {
    id: "scss",
    label: "SCSS variables",
    generate: (s) => {
      const lines = ROLE_ORDER.map((role) => `$${s.slug}-${role}: ${s.roles[role]};`).join("\n");
      return { filename: `${s.slug}.scss`, blob: textBlob(`// ${commentText(s.name)} — color.recipes\n${lines}\n`, "text/x-scss") };
    },
  },
  {
    id: "android",
    label: "Android (colors.xml)",
    generate: (s) => {
      const lines = ROLE_ORDER.map(
        (role) => `  <color name="${snake(s.slug)}_${role}">${s.roles[role].toUpperCase()}</color>`,
      ).join("\n");
      const xml = `<?xml version="1.0" encoding="utf-8"?>\n<!-- ${commentText(s.name)} — color.recipes -->\n<resources>\n${lines}\n</resources>\n`;
      return { filename: `${s.slug}-colors.xml`, blob: textBlob(xml, "application/xml") };
    },
  },
  {
    id: "xcassets",
    label: "Xcode color assets (.xcassets)",
    binary: true,
    generate: (s) => {
      const dir = `${s.slug}.xcassets`;
      const files: { name: string; data: Uint8Array }[] = [
        { name: `${dir}/Contents.json`, data: enc.encode(JSON.stringify({ info: { author: "xcode", version: 1 } }, null, 2)) },
      ];
      for (const role of ROLE_ORDER) {
        const { r, g, b } = hexToRgb(s.roles[role]);
        const contents = {
          colors: [
            {
              idiom: "universal",
              color: { "color-space": "srgb", components: { red: f3(r), green: f3(g), blue: f3(b), alpha: "1.000" } },
            },
          ],
          info: { author: "xcode", version: 1 },
        };
        files.push({ name: `${dir}/${s.slug}-${role}.colorset/Contents.json`, data: enc.encode(JSON.stringify(contents, null, 2)) });
      }
      return { filename: `${s.slug}.xcassets.zip`, blob: zipStore(files) };
    },
  },
  {
    id: "swift",
    label: "Swift (SwiftUI Color)",
    generate: (s) => {
      const ext = ROLE_ORDER.map((role) => {
        const { r, g, b } = hexToRgb(s.roles[role]);
        return `    static let ${camel(s.slug)}${cap(role)} = Color(red: ${f3(r)}, green: ${f3(g)}, blue: ${f3(b)})`;
      }).join("\n");
      return {
        filename: `${s.slug}.swift`,
        blob: textBlob(`import SwiftUI\n\n// ${commentText(s.name)} — color.recipes\nextension Color {\n${ext}\n}\n`, "text/x-swift"),
      };
    },
  },
  {
    id: "mui",
    label: "MUI theme",
    generate: (s) => {
      const r = s.roles;
      const body =
        `import { createTheme } from '@mui/material/styles';\n\n` +
        `// ${commentText(s.name)} — color.recipes\n` +
        `export const ${camel(s.slug)}Theme = createTheme({\n` +
        `  palette: {\n` +
        `    primary: { main: '${r.blue}' },\n` +
        `    secondary: { main: '${r.purple}' },\n` +
        `    error: { main: '${r.red}' },\n` +
        `    warning: { main: '${r.yellow}' },\n` +
        `    info: { main: '${r.cyan}' },\n` +
        `    success: { main: '${r.green}' },\n` +
        `    background: { default: '${r.background}', paper: '${mix(r.background, r.foreground, 0.05)}' },\n` +
        `    text: { primary: '${r.foreground}' },\n` +
        `  },\n});\n`;
      return { filename: `${s.slug}.mui.ts`, blob: textBlob(body, "text/typescript") };
    },
  },
  {
    id: "antd",
    label: "Ant Design theme",
    generate: (s) => {
      const r = s.roles;
      const body =
        `import type { ThemeConfig } from 'antd';\n\n` +
        `// ${commentText(s.name)} — color.recipes\n` +
        `export const ${camel(s.slug)}Theme: ThemeConfig = {\n` +
        `  token: {\n` +
        `    colorPrimary: '${r.blue}',\n` +
        `    colorSuccess: '${r.green}',\n` +
        `    colorWarning: '${r.yellow}',\n` +
        `    colorError: '${r.red}',\n` +
        `    colorInfo: '${r.cyan}',\n` +
        `    colorBgBase: '${r.background}',\n` +
        `    colorTextBase: '${r.foreground}',\n` +
        `  },\n};\n`;
      return { filename: `${s.slug}.antd.ts`, blob: textBlob(body, "text/typescript") };
    },
  },
  {
    id: "tailwind",
    label: "Tailwind config",
    generate: (s) => {
      const entries = ROLE_ORDER.map((role) => `          ${role}: '${s.roles[role]}',`).join("\n");
      const body =
        `// ${commentText(s.name)} — color.recipes\n` +
        `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n        ${camel(s.slug)}: {\n${entries}\n        },\n      },\n    },\n  },\n};\n`;
      return { filename: `${s.slug}.tailwind.js`, blob: textBlob(body, "text/javascript") };
    },
  },
];

// Editor / terminal themes (macOS Terminal, VS Code, vim, …).
export const EDITOR_FORMATS_EXP: ExportFormat[] = EDITOR_FORMATS;

/** The three download groups shown as submenus. */
export const FORMAT_GROUPS: { label: string; formats: ExportFormat[] }[] = [
  { label: "Swatches", formats: SWATCH_FORMATS },
  { label: "Code", formats: CODE_FORMATS },
  { label: "Editor Theme", formats: EDITOR_FORMATS_EXP },
];

/** Every format, flat (used to derive the copy list). */
export const FORMATS: ExportFormat[] = FORMAT_GROUPS.flatMap((g) => g.formats);

export function triggerDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
