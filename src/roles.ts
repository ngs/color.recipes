// Role derivation + palette helpers (SPEC §6). A scheme stores ten semantic
// roles (fg/bg + eight ANSI colors); this module derives a full role set from an
// arbitrary palette (used to accept legacy `colors` input in the contribution
// flow), plus the bright-ANSI and
// syntax-color mappings the editor-theme exports build on.
import { hexToOklch, oklchToHex, luminance, mix, type Oklch } from "./color.ts";
import { validateScheme, ROLE_KEYS, type Roles, type RoleKey, type Scheme, type Result } from "./validate.ts";

// OKLCH hue anchors (degrees) for the six chromatic ANSI slots.
const ANSI_HUES: Record<"red" | "yellow" | "green" | "cyan" | "blue" | "purple", number> = {
  red: 27,
  yellow: 95,
  green: 145,
  cyan: 195,
  blue: 262,
  purple: 328,
};

const clamp = (n: number, lo: number, hi: number): number => (n < lo ? lo : n > hi ? hi : n);

function hueDist(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Signed shortest angle from `from` to `to`, in (-180, 180]. */
function hueDelta(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

/** Nearest chromatic palette color to a target hue (skips near-grays). */
function nearestHue(list: Oklch[], target: number): Oklch | null {
  let best: Oklch | null = null;
  let bestScore = Infinity;
  for (const o of list) {
    if (o.c < 0.03) continue;
    // Prefer near-in-hue and reasonably chromatic candidates.
    const score = hueDist(o.h, target) + (0.2 - Math.min(o.c, 0.2)) * 60;
    if (score < bestScore) {
      bestScore = score;
      best = o;
    }
  }
  return best;
}

// How far an ANSI slot's hue may lean toward the palette from its anchor. The
// six anchors are >=50deg apart, so a bounded lean keeps all six hues distinct
// (no two slots can collapse onto the same palette color).
const HUE_NUDGE = 18;

/**
 * Derive a complete ten-role set from an arbitrary palette: darkest = background,
 * lightest = foreground, and each chromatic ANSI slot pulled to the nearest
 * palette hue (or its anchor) and normalized to one legible lightness band so the
 * eight ANSI colors read consistently on the background.
 */
export function deriveRolesFromColors(colors: string[]): Roles {
  const uniq = [...new Set(colors.map((c) => c.toLowerCase()))];
  const byLum = [...uniq].sort((a, b) => luminance(a) - luminance(b));
  const background = byLum[0] ?? "#000000";
  const foreground = byLum[byLum.length - 1] ?? "#ffffff";
  const okList = uniq.map(hexToOklch);

  const isDark = hexToOklch(background).l < 0.5;
  const bandL = isDark ? 0.74 : 0.55; // center lightness for the chromatic ANSI slots

  // Respect the source's colorfulness: the ANSI chroma tracks the palette's own
  // chroma (no fixed floor), so a monochrome/muted palette stays monochrome/muted
  // instead of being forced vivid. When there is little chroma to distinguish the
  // six slots, spread them across lightness instead (a legible grey ramp).
  const paletteMaxC = Math.max(0, ...okList.map((o) => o.c));
  const chromaTarget = Math.min(paletteMaxC * 1.15, 0.16);
  const satFactor = Math.min(chromaTarget / 0.07, 1); // 0 = grey, 1 = fully colored
  const spread = (1 - satFactor) * (isDark ? 0.16 : 0.13);

  // Ramp in the strip order (red…cyan) so a grey scheme reads as a smooth gradient.
  const ramp: (keyof typeof ANSI_HUES)[] = ["red", "green", "yellow", "blue", "purple", "cyan"];
  const chromatic = {} as Record<keyof typeof ANSI_HUES, string>;
  ramp.forEach((key, i) => {
    const target = ANSI_HUES[key];
    const cand = nearestHue(okList, target);
    // Lean the anchor hue toward the palette, but only a little, so every slot
    // stays a recognizable red/green/… when the palette is colorful.
    const h = cand ? (target + clamp(hueDelta(target, cand.h), -HUE_NUDGE, HUE_NUDGE) + 360) % 360 : target;
    const t = i / (ramp.length - 1); // 0..1 across the six slots
    const L = clamp(bandL - spread / 2 + spread * t, 0.22, 0.94);
    chromatic[key] = oklchToHex({ l: L, c: chromaTarget, h });
  });

  return {
    background,
    foreground,
    // Nudged a hair off bg/fg so black/white stay recognizable ANSI slots.
    black: mix(background, foreground, 0.1),
    white: mix(foreground, background, 0.1),
    red: chromatic.red,
    green: chromatic.green,
    yellow: chromatic.yellow,
    blue: chromatic.blue,
    purple: chromatic.purple,
    cyan: chromatic.cyan,
  };
}

/** The bright (8-15) ANSI variants derived from the normal roles. */
export function ansiBright(roles: Roles): Record<RoleKey, string> {
  const lift = (hex: string, dl: number): string => {
    const o = hexToOklch(hex);
    return oklchToHex({ l: clamp(o.l + dl, 0, 1), c: o.c, h: o.h });
  };
  return {
    background: roles.background,
    foreground: roles.foreground,
    black: mix(roles.black, roles.foreground, 0.32),
    white: roles.foreground,
    red: lift(roles.red, 0.07),
    green: lift(roles.green, 0.07),
    yellow: lift(roles.yellow, 0.07),
    blue: lift(roles.blue, 0.07),
    purple: lift(roles.purple, 0.07),
    cyan: lift(roles.cyan, 0.07),
  };
}

/** The 16 ANSI colors (0-7 normal, 8-15 bright) for exports that need them. */
export function ansi16(roles: Roles): string[] {
  const b = ansiBright(roles);
  return [
    roles.black,
    roles.red,
    roles.green,
    roles.yellow,
    roles.blue,
    roles.purple,
    roles.cyan,
    roles.white,
    b.black,
    b.red,
    b.green,
    b.yellow,
    b.blue,
    b.purple,
    b.cyan,
    b.white,
  ];
}

// Syntax color mapping shared by the live code editor and the editor-theme
// exports, so the in-app preview matches what a downloaded theme renders.
export interface SyntaxColors {
  bg: string;
  base: string;
  comment: string;
  keyword: string;
  string: string;
  number: string;
  func: string;
  type: string;
  constant: string;
  variable: string;
  operator: string;
  property: string;
}

export function syntaxColors(roles: Roles): SyntaxColors {
  return {
    bg: roles.background,
    base: roles.foreground,
    comment: mix(roles.background, roles.foreground, 0.45),
    keyword: roles.purple,
    string: roles.green,
    number: roles.yellow,
    func: roles.blue,
    type: roles.cyan,
    constant: roles.red,
    variable: roles.foreground,
    operator: mix(roles.foreground, roles.background, 0.25),
    property: roles.cyan,
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Turn a pasted AI object into a complete, validated scheme (contribution flow).
 * Accepts either the new `roles` shape (partial roles are completed by
 * derivation) or the legacy `colors` array (fully derived). The app fills
 * version/source/createdAt.
 */
export function completeScheme(parsed: unknown, today: string): Result<Scheme> {
  if (!isObject(parsed)) return { ok: false, errors: ["expected a JSON object"] };

  let roles: Roles | undefined;
  if (isObject(parsed.roles)) {
    const provided: Partial<Record<RoleKey, string>> = {};
    for (const key of ROLE_KEYS) {
      const v = (parsed.roles as Record<string, unknown>)[key];
      if (typeof v === "string" && HEX.test(v)) provided[key] = v.toLowerCase();
    }
    const values = Object.values(provided);
    if (values.length === ROLE_KEYS.length) {
      roles = provided as Roles;
    } else if (values.length >= 2) {
      // Complete the missing roles from whatever hues were supplied.
      roles = { ...deriveRolesFromColors(values), ...provided };
    } else {
      return { ok: false, errors: ['"roles" must supply at least 2 valid #RRGGBB colors'] };
    }
  } else if (Array.isArray(parsed.colors)) {
    const colors = parsed.colors.filter((c): c is string => typeof c === "string" && HEX.test(c));
    if (colors.length < 2) return { ok: false, errors: ['"colors" must be an array of #RRGGBB hex strings'] };
    roles = deriveRolesFromColors(colors);
  } else {
    return { ok: false, errors: ['expected "roles" or "colors"'] };
  }

  const scheme = {
    version: 2 as const,
    name: typeof parsed.name === "string" ? parsed.name.trim() : parsed.name,
    tags: parsed.tags,
    roles,
    ...(Array.isArray(parsed.display) ? { display: parsed.display } : {}),
    source: "ai" as const,
    createdAt: today,
  };
  return validateScheme(scheme);
}
