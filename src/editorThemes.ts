// Editor / terminal theme exports. Every generator maps a scheme's ten roles
// (plus derived bright-ANSI and syntax colors) into one editor's native theme
// file. Formats are grouped under "Editor Theme" in the download menu.
import type { IndexedScheme } from "./types.ts";
import { hexToRgb, mix } from "./color.ts";
import { hexToOklch } from "./color.ts";
import { ansi16, ansiBright, syntaxColors } from "./roles.ts";
import type { Roles } from "./validate.ts";

export interface ThemeFormat {
  id: string;
  label: string;
  binary?: boolean;
  generate(scheme: IndexedScheme): { filename: string; blob: Blob };
}

const enc = new TextEncoder();
const textBlob = (text: string, mime: string): Blob => new Blob([text], { type: `${mime};charset=utf-8` });

const noHash = (hex: string): string => hex.replace(/^#/, "").toLowerCase();
const upperHex = (hex: string): string => "#" + noHash(hex).toUpperCase();
const f = (n: number): string => n.toFixed(6);
const rgb01 = (hex: string): { r: number; g: number; b: number } => {
  const { r, g, b } = hexToRgb(hex);
  return { r: r / 255, g: g / 255, b: b / 255 };
};
// Neutralize newlines / comment terminators when embedding an untrusted scheme
// name in a generated comment (#, ", /* */): names are only length-validated, so
// a newline or "*/" could inject lines into the exported theme. Mirrors
// export.ts's commentText.
const commentText = (s: string): string =>
  s.replace(/[\r\n]+/g, " ").replace(/--+/g, "-").replace(/\*\//g, "* /").trim();
const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const isDark = (roles: Roles): boolean => hexToOklch(roles.background).l < 0.5;

// A few derived UI colors shared across formats.
interface Ui {
  cursor: string;
  selection: string;
  lineHighlight: string;
  bold: string;
  gutter: string;
}
function ui(roles: Roles): Ui {
  return {
    cursor: roles.foreground,
    selection: mix(roles.background, roles.foreground, 0.24),
    lineHighlight: mix(roles.background, roles.foreground, 0.07),
    bold: ansiBright(roles).white,
    gutter: mix(roles.background, roles.foreground, 0.4),
  };
}

// ---------- base64 (no btoa dependency, so tests run under Node too) ----------
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function base64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64[((b1 & 15) << 2) | (b2 >> 6)] : "=";
    out += i + 2 < bytes.length ? B64[b2 & 63] : "=";
  }
  return out;
}
const b64str = (s: string): string => base64(enc.encode(s));

// ---------- iTerm2 ----------
function itermColor(hex: string): string {
  const { r, g, b } = rgb01(hex);
  return (
    `\t\t<key>Color Space</key>\n\t\t<string>sRGB</string>\n` +
    `\t\t<key>Alpha Component</key>\n\t\t<real>1</real>\n` +
    `\t\t<key>Red Component</key>\n\t\t<real>${f(r)}</real>\n` +
    `\t\t<key>Green Component</key>\n\t\t<real>${f(g)}</real>\n` +
    `\t\t<key>Blue Component</key>\n\t\t<real>${f(b)}</real>`
  );
}
function iterm(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const u = ui(roles);
  const c16 = ansi16(roles);
  const entries: [string, string][] = [];
  c16.forEach((hex, i) => entries.push([`Ansi ${i} Color`, hex]));
  entries.push(
    ["Background Color", roles.background],
    ["Foreground Color", roles.foreground],
    ["Bold Color", u.bold],
    ["Cursor Color", u.cursor],
    ["Cursor Text Color", roles.background],
    ["Selection Color", u.selection],
    ["Selected Text Color", roles.foreground],
    ["Link Color", roles.blue],
  );
  const body = entries
    .map(([k, hex]) => `\t<key>${k}</key>\n\t<dict>\n${itermColor(hex)}\n\t</dict>`)
    .join("\n");
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n` +
    `<plist version="1.0">\n<dict>\n${body}\n</dict>\n</plist>\n`;
  return { filename: `${scheme.slug}.itermcolors`, blob: textBlob(xml, "application/xml") };
}

// ---------- macOS Terminal ----------
// Each color is an NSKeyedArchiver archive of an NSColor. We emit the archive as
// an XML plist (which NSKeyedUnarchiver accepts) so no binary-plist encoder is
// needed, then base64 it as the profile's <data> value.
function nsColorArchive(hex: string): string {
  const { r, g, b } = rgb01(hex);
  const nsrgb = b64str(`${f(r)} ${f(g)} ${f(b)} 1\0`);
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n` +
    `<plist version="1.0"><dict>` +
    `<key>$archiver</key><string>NSKeyedArchiver</string>` +
    `<key>$objects</key><array><string>$null</string>` +
    `<dict><key>$class</key><dict><key>CF$UID</key><integer>2</integer></dict>` +
    `<key>NSColorSpace</key><integer>1</integer>` +
    `<key>NSRGB</key><data>${nsrgb}</data></dict>` +
    `<dict><key>$classes</key><array><string>NSColor</string><string>NSObject</string></array>` +
    `<key>$classname</key><string>NSColor</string></dict></array>` +
    `<key>$top</key><dict><key>root</key><dict><key>CF$UID</key><integer>1</integer></dict></dict>` +
    `<key>$version</key><integer>100000</integer></dict></plist>`;
  return b64str(xml);
}
function macTerminal(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const u = ui(roles);
  const b = ansiBright(roles);
  const colors: [string, string][] = [
    ["BackgroundColor", roles.background],
    ["TextColor", roles.foreground],
    ["TextBoldColor", u.bold],
    ["CursorColor", u.cursor],
    ["SelectionColor", u.selection],
    ["ANSIBlackColor", roles.black],
    ["ANSIRedColor", roles.red],
    ["ANSIGreenColor", roles.green],
    ["ANSIYellowColor", roles.yellow],
    ["ANSIBlueColor", roles.blue],
    ["ANSIMagentaColor", roles.purple],
    ["ANSICyanColor", roles.cyan],
    ["ANSIWhiteColor", roles.white],
    ["ANSIBrightBlackColor", b.black],
    ["ANSIBrightRedColor", b.red],
    ["ANSIBrightGreenColor", b.green],
    ["ANSIBrightYellowColor", b.yellow],
    ["ANSIBrightBlueColor", b.blue],
    ["ANSIBrightMagentaColor", b.purple],
    ["ANSIBrightCyanColor", b.cyan],
    ["ANSIBrightWhiteColor", b.white],
  ];
  const body = colors
    .map(([k, hex]) => `\t<key>${k}</key>\n\t<data>\n\t${nsColorArchive(hex)}\n\t</data>`)
    .join("\n");
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n` +
    `<plist version="1.0">\n<dict>\n` +
    `\t<key>name</key>\n\t<string>${esc(scheme.name)}</string>\n` +
    `\t<key>type</key>\n\t<string>Window Settings</string>\n` +
    `\t<key>ProfileCurrentVersion</key>\n\t<real>2.0699999999999998</real>\n` +
    `${body}\n</dict>\n</plist>\n`;
  return { filename: `${scheme.slug}.terminal`, blob: textBlob(xml, "application/xml") };
}

// ---------- Windows Terminal ----------
function windowsTerminal(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const u = ui(roles);
  const b = ansiBright(roles);
  const obj = {
    name: scheme.name,
    background: upperHex(roles.background),
    foreground: upperHex(roles.foreground),
    cursorColor: upperHex(u.cursor),
    selectionBackground: upperHex(u.selection),
    black: upperHex(roles.black),
    red: upperHex(roles.red),
    green: upperHex(roles.green),
    yellow: upperHex(roles.yellow),
    blue: upperHex(roles.blue),
    purple: upperHex(roles.purple),
    cyan: upperHex(roles.cyan),
    white: upperHex(roles.white),
    brightBlack: upperHex(b.black),
    brightRed: upperHex(b.red),
    brightGreen: upperHex(b.green),
    brightYellow: upperHex(b.yellow),
    brightBlue: upperHex(b.blue),
    brightPurple: upperHex(b.purple),
    brightCyan: upperHex(b.cyan),
    brightWhite: upperHex(b.white),
  };
  return {
    filename: `${scheme.slug}.terminal-scheme.json`,
    blob: textBlob(JSON.stringify(obj, null, 2) + "\n", "application/json"),
  };
}

// ---------- Ghostty ----------
function ghostty(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const u = ui(roles);
  const pal = ansi16(roles)
    .map((hex, i) => `palette = ${i}=${upperHex(hex)}`)
    .join("\n");
  const body =
    `# ${commentText(scheme.name)} — color.recipes\n` +
    `background = ${upperHex(roles.background)}\n` +
    `foreground = ${upperHex(roles.foreground)}\n` +
    `cursor-color = ${upperHex(u.cursor)}\n` +
    `selection-background = ${upperHex(u.selection)}\n` +
    `selection-foreground = ${upperHex(roles.foreground)}\n` +
    `${pal}\n`;
  return { filename: `${scheme.slug}.ghostty`, blob: textBlob(body, "text/plain") };
}

// ---------- Alacritty ----------
function alacritty(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const u = ui(roles);
  const b = ansiBright(roles);
  const q = (hex: string): string => `"${upperHex(hex)}"`;
  const body =
    `# ${commentText(scheme.name)} — color.recipes\n\n` +
    `[colors.primary]\n` +
    `background = ${q(roles.background)}\n` +
    `foreground = ${q(roles.foreground)}\n\n` +
    `[colors.cursor]\n` +
    `text = ${q(roles.background)}\n` +
    `cursor = ${q(u.cursor)}\n\n` +
    `[colors.selection]\n` +
    `text = ${q(roles.foreground)}\n` +
    `background = ${q(u.selection)}\n\n` +
    `[colors.normal]\n` +
    `black = ${q(roles.black)}\n` +
    `red = ${q(roles.red)}\n` +
    `green = ${q(roles.green)}\n` +
    `yellow = ${q(roles.yellow)}\n` +
    `blue = ${q(roles.blue)}\n` +
    `magenta = ${q(roles.purple)}\n` +
    `cyan = ${q(roles.cyan)}\n` +
    `white = ${q(roles.white)}\n\n` +
    `[colors.bright]\n` +
    `black = ${q(b.black)}\n` +
    `red = ${q(b.red)}\n` +
    `green = ${q(b.green)}\n` +
    `yellow = ${q(b.yellow)}\n` +
    `blue = ${q(b.blue)}\n` +
    `magenta = ${q(b.purple)}\n` +
    `cyan = ${q(b.cyan)}\n` +
    `white = ${q(b.white)}\n`;
  return { filename: `${scheme.slug}.toml`, blob: textBlob(body, "application/toml") };
}

// ---------- vim ----------
function vim(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const s = syntaxColors(roles);
  const u = ui(roles);
  const dark = isDark(roles);
  const hi = (group: string, fg?: string, bg?: string, extra = ""): string =>
    `hi ${group}${fg ? ` guifg=${fg}` : ""}${bg ? ` guibg=${bg}` : ""}${extra}`;
  const ansi = ansi16(roles)
    .map((hex) => `'${hex}'`)
    .join(", ");
  const lines = [
    `" ${commentText(scheme.name)} — color.recipes`,
    `set background=${dark ? "dark" : "light"}`,
    `hi clear`,
    `if exists("syntax_on")`,
    `  syntax reset`,
    `endif`,
    `let g:colors_name = "${scheme.slug}"`,
    ``,
    hi("Normal", roles.foreground, roles.background),
    hi("Comment", s.comment, undefined, " gui=italic"),
    hi("Constant", s.constant),
    hi("String", s.string),
    hi("Character", s.string),
    hi("Number", s.number),
    hi("Boolean", s.constant),
    hi("Float", s.number),
    hi("Identifier", s.property),
    hi("Function", s.func),
    hi("Statement", s.keyword),
    hi("Keyword", s.keyword),
    hi("Conditional", s.keyword),
    hi("Repeat", s.keyword),
    hi("Operator", s.operator),
    hi("Type", s.type),
    hi("StorageClass", s.keyword),
    hi("PreProc", roles.purple),
    hi("Include", roles.purple),
    hi("Special", roles.purple),
    hi("Todo", roles.yellow, roles.background, " gui=bold"),
    hi("Error", roles.red),
    hi("LineNr", u.gutter, roles.background),
    hi("CursorLineNr", roles.foreground, u.lineHighlight),
    hi("CursorLine", undefined, u.lineHighlight),
    hi("CursorColumn", undefined, u.lineHighlight),
    hi("Cursor", roles.background, u.cursor),
    hi("Visual", undefined, u.selection),
    hi("Search", roles.background, roles.yellow),
    hi("MatchParen", roles.background, roles.cyan),
    hi("Pmenu", roles.foreground, u.lineHighlight),
    hi("PmenuSel", roles.background, roles.blue),
    hi("StatusLine", roles.foreground, u.selection),
    hi("VertSplit", u.gutter, roles.background),
    hi("NonText", u.gutter),
    hi("Directory", roles.blue),
    hi("Title", roles.green),
    ``,
    `if has('nvim')`,
    `  let g:terminal_color_0 = '${roles.black}'`,
    `endif`,
    `let g:terminal_ansi_colors = [${ansi}]`,
    ``,
  ];
  return { filename: `${scheme.slug}.vim`, blob: textBlob(lines.join("\n"), "text/plain") };
}

// ---------- VS Code ----------
function vscode(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const s = syntaxColors(roles);
  const u = ui(roles);
  const b = ansiBright(roles);
  const panel = mix(roles.background, roles.foreground, 0.04);
  const theme = {
    name: scheme.name,
    type: isDark(roles) ? "dark" : "light",
    colors: {
      "editor.background": roles.background,
      "editor.foreground": roles.foreground,
      "editor.lineHighlightBackground": u.lineHighlight,
      "editor.selectionBackground": u.selection,
      "editorCursor.foreground": u.cursor,
      "editorLineNumber.foreground": u.gutter,
      "editorLineNumber.activeForeground": roles.foreground,
      "editorWhitespace.foreground": mix(roles.background, roles.foreground, 0.2),
      "editorIndentGuide.background1": mix(roles.background, roles.foreground, 0.14),
      "focusBorder": roles.blue,
      "activityBar.background": panel,
      "activityBar.foreground": roles.foreground,
      "sideBar.background": panel,
      "sideBar.foreground": roles.foreground,
      "statusBar.background": u.selection,
      "statusBar.foreground": roles.foreground,
      "titleBar.activeBackground": panel,
      "titleBar.activeForeground": roles.foreground,
      "tab.activeBackground": roles.background,
      "tab.inactiveBackground": panel,
      "tab.activeForeground": roles.foreground,
      "terminal.background": roles.background,
      "terminal.foreground": roles.foreground,
      "terminal.ansiBlack": roles.black,
      "terminal.ansiRed": roles.red,
      "terminal.ansiGreen": roles.green,
      "terminal.ansiYellow": roles.yellow,
      "terminal.ansiBlue": roles.blue,
      "terminal.ansiMagenta": roles.purple,
      "terminal.ansiCyan": roles.cyan,
      "terminal.ansiWhite": roles.white,
      "terminal.ansiBrightBlack": b.black,
      "terminal.ansiBrightRed": b.red,
      "terminal.ansiBrightGreen": b.green,
      "terminal.ansiBrightYellow": b.yellow,
      "terminal.ansiBrightBlue": b.blue,
      "terminal.ansiBrightMagenta": b.purple,
      "terminal.ansiBrightCyan": b.cyan,
      "terminal.ansiBrightWhite": b.white,
    },
    tokenColors: [
      { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: s.comment, fontStyle: "italic" } },
      { scope: ["string", "string.quoted"], settings: { foreground: s.string } },
      { scope: ["constant.numeric"], settings: { foreground: s.number } },
      { scope: ["constant.language", "constant.character", "support.constant"], settings: { foreground: s.constant } },
      { scope: ["keyword", "storage", "keyword.control"], settings: { foreground: s.keyword } },
      { scope: ["keyword.operator"], settings: { foreground: s.operator } },
      { scope: ["entity.name.function", "support.function", "meta.function-call"], settings: { foreground: s.func } },
      { scope: ["entity.name.type", "entity.name.class", "support.type", "support.class"], settings: { foreground: s.type } },
      { scope: ["variable", "meta.definition.variable"], settings: { foreground: s.variable } },
      { scope: ["entity.name.tag"], settings: { foreground: s.constant } },
      { scope: ["support.type.property-name", "meta.object-literal.key"], settings: { foreground: s.property } },
    ],
  };
  return {
    filename: `${scheme.slug}-color-theme.json`,
    blob: textBlob(JSON.stringify(theme, null, 2) + "\n", "application/json"),
  };
}

// ---------- Visual Studio (.vssettings) ----------
// VS stores colors as a DWORD literal 0x00BBGGRR; 0x02000000 means "automatic".
function vsColor(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const h2 = (n: number): string => n.toString(16).padStart(2, "0").toUpperCase();
  return `0x00${h2(b)}${h2(g)}${h2(r)}`;
}
function visualStudio(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const s = syntaxColors(roles);
  const AUTO = "0x02000000";
  const item = (name: string, fg: string, bg = AUTO): string =>
    `\t\t\t\t\t\t<Item Name="${name}" Foreground="${fg}" Background="${bg}" BoldFont="No"/>`;
  const items = [
    item("Plain Text", vsColor(roles.foreground), vsColor(roles.background)),
    item("Comment", vsColor(s.comment)),
    item("Keyword", vsColor(s.keyword)),
    item("String", vsColor(s.string)),
    item("Number", vsColor(s.number)),
    item("Identifier", vsColor(roles.foreground)),
    item("User Types", vsColor(s.type)),
    item("User Types(Value types)", vsColor(s.type)),
    item("User Members(Methods)", vsColor(s.func)),
    item("Operator", vsColor(s.operator)),
    item("Preprocessor Keyword", vsColor(roles.purple)),
    item("Line Number", vsColor(ui(roles).gutter), vsColor(roles.background)),
    item("Selected Text", AUTO, vsColor(ui(roles).selection)),
  ].join("\n");
  const xml =
    `<?xml version="1.0" encoding="utf-8"?>\n` +
    `<UserSettings>\n` +
    `\t<ApplicationIdentity version="17.0"/>\n` +
    `\t<ToolsOptions>\n` +
    `\t\t<ToolsOptionsCategory name="Environment" RegisteredName="Environment">\n` +
    `\t\t\t<ToolsOptionsSubCategory name="FontsAndColors" RegisteredName="FontsAndColors" PackageName="Visual Studio Environment Package">\n` +
    `\t\t\t\t<FontsAndColors Version="2.0">\n` +
    `\t\t\t\t\t<Categories>\n` +
    `\t\t\t\t\t\t<Category GUID="{75A05685-00A8-4DED-BAE5-E7A50BFA929A}" FontName="Consolas" FontSize="10" CharSet="1" FontIsDefault="Yes">\n` +
    `\t\t\t\t\t\t\t<Items>\n${items}\n\t\t\t\t\t\t\t</Items>\n` +
    `\t\t\t\t\t\t</Category>\n` +
    `\t\t\t\t\t</Categories>\n` +
    `\t\t\t\t</FontsAndColors>\n` +
    `\t\t\t</ToolsOptionsSubCategory>\n` +
    `\t\t</ToolsOptionsCategory>\n` +
    `\t</ToolsOptions>\n` +
    `</UserSettings>\n`;
  return { filename: `${scheme.slug}.vssettings`, blob: textBlob(xml, "application/xml") };
}

// ---------- Xcode (.xccolortheme) ----------
function xcColor(hex: string): string {
  const { r, g, b } = rgb01(hex);
  return `${f(r)} ${f(g)} ${f(b)} 1`;
}
function xcodeTheme(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const s = syntaxColors(roles);
  const u = ui(roles);
  const syntax: [string, string][] = [
    ["xcode.syntax.comment", s.comment],
    ["xcode.syntax.comment.doc", s.comment],
    ["xcode.syntax.comment.doc.keyword", mix(s.comment, roles.foreground, 0.3)],
    ["xcode.syntax.string", s.string],
    ["xcode.syntax.character", s.string],
    ["xcode.syntax.number", s.number],
    ["xcode.syntax.keyword", s.keyword],
    ["xcode.syntax.identifier.function", s.func],
    ["xcode.syntax.identifier.function.system", roles.blue],
    ["xcode.syntax.identifier.type", s.type],
    ["xcode.syntax.identifier.type.system", roles.cyan],
    ["xcode.syntax.identifier.constant", s.constant],
    ["xcode.syntax.identifier.variable", s.variable],
    ["xcode.syntax.identifier.class", s.type],
    ["xcode.syntax.plain", roles.foreground],
    ["xcode.syntax.preprocessor", roles.purple],
    ["xcode.syntax.attribute", roles.yellow],
    ["xcode.syntax.mark", s.comment],
    ["xcode.syntax.url", roles.blue],
  ];
  const syntaxDict = syntax
    .map(([k, hex]) => `\t\t<key>${k}</key>\n\t\t<string>${xcColor(hex)}</string>`)
    .join("\n");
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n` +
    `<plist version="1.0">\n<dict>\n` +
    `\t<key>DVTSourceTextBackground</key>\n\t<string>${xcColor(roles.background)}</string>\n` +
    `\t<key>DVTSourceTextInsertionPointColor</key>\n\t<string>${xcColor(u.cursor)}</string>\n` +
    `\t<key>DVTSourceTextSelectionColor</key>\n\t<string>${xcColor(u.selection)}</string>\n` +
    `\t<key>DVTSourceTextInvisiblesColor</key>\n\t<string>${xcColor(u.gutter)}</string>\n` +
    `\t<key>DVTConsoleTextColor</key>\n\t<string>${xcColor(roles.foreground)}</string>\n` +
    `\t<key>DVTConsoleDebuggerInputTextColor</key>\n\t<string>${xcColor(roles.foreground)}</string>\n` +
    `\t<key>DVTConsoleDebuggerOutputTextColor</key>\n\t<string>${xcColor(roles.green)}</string>\n` +
    `\t<key>DVTSourceTextSyntaxColors</key>\n\t<dict>\n${syntaxDict}\n\t</dict>\n` +
    `</dict>\n</plist>\n`;
  return { filename: `${scheme.slug}.xccolortheme`, blob: textBlob(xml, "application/xml") };
}

// ---------- JetBrains (.icls) ----------
function jetbrains(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const s = syntaxColors(roles);
  const u = ui(roles);
  const b = ansiBright(roles);
  const v = (hex: string): string => noHash(hex);
  const attr = (name: string, fg?: string, bg?: string, extra = ""): string =>
    `\t\t<option name="${name}">\n\t\t\t<value>\n` +
    (fg ? `\t\t\t\t<option name="FOREGROUND" value="${v(fg)}"/>\n` : "") +
    (bg ? `\t\t\t\t<option name="BACKGROUND" value="${v(bg)}"/>\n` : "") +
    extra +
    `\t\t\t</value>\n\t\t</option>`;
  const colors: [string, string][] = [
    ["CARET_COLOR", u.cursor],
    ["CONSOLE_BACKGROUND_KEY", roles.background],
    ["GUTTER_BACKGROUND", roles.background],
    ["INDENT_GUIDE", mix(roles.background, roles.foreground, 0.16)],
    ["LINE_NUMBERS_COLOR", u.gutter],
    ["SELECTION_BACKGROUND", u.selection],
    ["CARET_ROW_COLOR", u.lineHighlight],
    ["CONSOLE_BLACK_OUTPUT", roles.black],
    ["CONSOLE_RED_OUTPUT", roles.red],
    ["CONSOLE_GREEN_OUTPUT", roles.green],
    ["CONSOLE_YELLOW_OUTPUT", roles.yellow],
    ["CONSOLE_BLUE_OUTPUT", roles.blue],
    ["CONSOLE_MAGENTA_OUTPUT", roles.purple],
    ["CONSOLE_CYAN_OUTPUT", roles.cyan],
    ["CONSOLE_GRAY_OUTPUT", roles.white],
    ["CONSOLE_DARKGRAY_OUTPUT", b.black],
    ["CONSOLE_RED_BRIGHT_OUTPUT", b.red],
    ["CONSOLE_GREEN_BRIGHT_OUTPUT", b.green],
    ["CONSOLE_YELLOW_BRIGHT_OUTPUT", b.yellow],
    ["CONSOLE_BLUE_BRIGHT_OUTPUT", b.blue],
    ["CONSOLE_MAGENTA_BRIGHT_OUTPUT", b.purple],
    ["CONSOLE_CYAN_BRIGHT_OUTPUT", b.cyan],
    ["CONSOLE_WHITE_BRIGHT_OUTPUT", b.white],
  ];
  const colorOpts = colors.map(([k, hex]) => `\t\t<option name="${k}" value="${v(hex)}"/>`).join("\n");
  const attrs = [
    attr("TEXT", roles.foreground, roles.background),
    attr("DEFAULT_KEYWORD", s.keyword),
    attr("DEFAULT_STRING", s.string),
    attr("DEFAULT_NUMBER", s.number),
    attr("DEFAULT_LINE_COMMENT", s.comment),
    attr("DEFAULT_BLOCK_COMMENT", s.comment),
    attr("DEFAULT_DOC_COMMENT", s.comment),
    attr("DEFAULT_FUNCTION_DECLARATION", s.func),
    attr("DEFAULT_FUNCTION_CALL", s.func),
    attr("DEFAULT_CLASS_NAME", s.type),
    attr("DEFAULT_CLASS_REFERENCE", s.type),
    attr("DEFAULT_CONSTANT", s.constant),
    attr("DEFAULT_IDENTIFIER", s.variable),
    attr("DEFAULT_INSTANCE_FIELD", s.property),
    attr("DEFAULT_OPERATION_SIGN", s.operator),
    attr("DEFAULT_PARENTHS", s.operator),
    attr("DEFAULT_BRACES", s.operator),
    attr("DEFAULT_COMMA", s.operator),
  ].join("\n");
  const xml =
    `<scheme name="${esc(scheme.name)}" version="142" parent_scheme="${isDark(roles) ? "Darcula" : "Default"}">\n` +
    `\t<colors>\n${colorOpts}\n\t</colors>\n` +
    `\t<attributes>\n${attrs}\n\t</attributes>\n` +
    `</scheme>\n`;
  return { filename: `${scheme.slug}.icls`, blob: textBlob(xml, "application/xml") };
}

// ---------- Sublime Text ----------
function sublime(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const s = syntaxColors(roles);
  const u = ui(roles);
  const obj = {
    name: scheme.name,
    author: "color.recipes",
    variables: {},
    globals: {
      background: roles.background,
      foreground: roles.foreground,
      caret: u.cursor,
      line_highlight: u.lineHighlight,
      selection: u.selection,
      gutter: roles.background,
      gutter_foreground: u.gutter,
    },
    rules: [
      { name: "Comment", scope: "comment", foreground: s.comment, font_style: "italic" },
      { name: "String", scope: "string", foreground: s.string },
      { name: "Number", scope: "constant.numeric", foreground: s.number },
      { name: "Constant", scope: "constant.language, constant.character, support.constant", foreground: s.constant },
      { name: "Keyword", scope: "keyword, storage", foreground: s.keyword },
      { name: "Operator", scope: "keyword.operator", foreground: s.operator },
      { name: "Function", scope: "entity.name.function, support.function", foreground: s.func },
      { name: "Type", scope: "entity.name.type, entity.name.class, support.type, support.class", foreground: s.type },
      { name: "Variable", scope: "variable", foreground: s.variable },
      { name: "Tag", scope: "entity.name.tag", foreground: s.constant },
      { name: "Key", scope: "support.type.property-name, meta.object-literal.key", foreground: s.property },
    ],
  };
  return {
    filename: `${scheme.slug}.sublime-color-scheme`,
    blob: textBlob(JSON.stringify(obj, null, 2) + "\n", "application/json"),
  };
}

// ---------- Nova (Panic) ----------
// Nova themes are CSS with a fixed selector vocabulary (meta.* for chrome,
// bare token selectors for syntax, terminal.* for the ANSI palette).
function nova(scheme: IndexedScheme): { filename: string; blob: Blob } {
  const { roles } = scheme;
  const s = syntaxColors(roles);
  const u = ui(roles);
  const b = ansiBright(roles);
  const rule = (sel: string, decls: Record<string, string>): string =>
    `${sel} {\n${Object.entries(decls)
      .map(([k, val]) => `  ${k}: ${val};`)
      .join("\n")}\n}`;
  const css = [
    `/* ${commentText(scheme.name)} — color.recipes */`,
    rule("meta", { "-theme-interface-style": isDark(roles) ? "dark" : "light" }),
    rule("meta.document", { "background-color": roles.background }),
    rule("meta.text", { color: roles.foreground }),
    rule("meta.text.selected", { "background-color": u.selection }),
    rule("meta.insertion-point", { "background-color": u.cursor }),
    rule("meta.cursor", { "background-color": u.lineHighlight }),
    rule("meta.indentguide", { "border-color": mix(roles.background, roles.foreground, 0.16) }),
    rule("meta.invisible", { color: u.gutter }),
    rule("meta.gutter", { "background-color": roles.background, color: u.gutter }),
    rule("meta.gutter.selected", { color: roles.foreground }),
    rule("comment", { color: s.comment, "font-style": "italic" }),
    rule("keyword", { color: s.keyword }),
    rule("value", { color: s.number }),
    rule("number", { color: s.number }),
    rule("string", { color: s.string }),
    rule("string.escape", { color: roles.yellow }),
    rule("operator", { color: s.operator }),
    rule("identifier.core", { color: roles.foreground }),
    rule("identifier.type", { color: s.type }),
    rule("identifier.function", { color: s.func }),
    rule("identifier.constant", { color: s.constant }),
    rule("identifier.argument", { color: roles.foreground }),
    rule("identifier.key", { color: s.property }),
    rule("tag", { color: s.constant }),
    rule("tag.attribute.name", { color: s.property }),
    rule("tag.attribute.value", { color: s.string }),
    rule("processing", { color: roles.purple }),
    rule("link", { color: roles.blue }),
    rule("invalid", { color: roles.red }),
    rule("terminal.black", { color: roles.black }),
    rule("terminal.red", { color: roles.red }),
    rule("terminal.green", { color: roles.green }),
    rule("terminal.yellow", { color: roles.yellow }),
    rule("terminal.blue", { color: roles.blue }),
    rule("terminal.magenta", { color: roles.purple }),
    rule("terminal.cyan", { color: roles.cyan }),
    rule("terminal.white", { color: roles.white }),
    rule("terminal.bright-black", { color: b.black }),
    rule("terminal.bright-red", { color: b.red }),
    rule("terminal.bright-green", { color: b.green }),
    rule("terminal.bright-yellow", { color: b.yellow }),
    rule("terminal.bright-blue", { color: b.blue }),
    rule("terminal.bright-magenta", { color: b.purple }),
    rule("terminal.bright-cyan", { color: b.cyan }),
    rule("terminal.bright-white", { color: b.white }),
    "",
  ].join("\n\n");
  return { filename: `${scheme.slug}.nova.css`, blob: textBlob(css, "text/css") };
}

export const EDITOR_FORMATS: ThemeFormat[] = [
  { id: "macterm", label: "macOS Terminal", generate: macTerminal },
  { id: "iterm", label: "iTerm2", generate: iterm },
  { id: "winterm", label: "Windows Terminal", generate: windowsTerminal },
  { id: "ghostty", label: "Ghostty", generate: ghostty },
  { id: "alacritty", label: "Alacritty", generate: alacritty },
  { id: "vim", label: "Vim / Neovim", generate: vim },
  { id: "vscode", label: "VS Code", generate: vscode },
  { id: "vsstudio", label: "Visual Studio", generate: visualStudio },
  { id: "xcodetheme", label: "Xcode", generate: xcodeTheme },
  { id: "jetbrains", label: "JetBrains (.icls)", generate: jetbrains },
  { id: "sublime", label: "Sublime Text", generate: sublime },
  { id: "nova", label: "Nova", generate: nova },
];
