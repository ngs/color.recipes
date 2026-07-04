// Shared scheme validation (SPEC §6, §7).
//
// This mirrors schema/scheme.schema.json, which is the canonical contract and is
// enforced on committed data in CI (scripts/validate-schemes.ts via ajv). This
// module is imported by BOTH the browser client and the Worker, so it must stay
// dependency-free and avoid runtime code generation: the Workers runtime forbids
// `eval`/`new Function`, which rules out running ajv directly there.
//
// Keep the rules below in sync with scheme.schema.json.

// The ten semantic roles every scheme carries (SPEC §6). fg/bg plus the eight
// normal ANSI colors — the single source of truth for the gallery bars, the
// swatch/OG exports, and every editor-theme export.
export const ROLE_KEYS = [
  "background",
  "foreground",
  "black",
  "red",
  "green",
  "yellow",
  "blue",
  "purple",
  "cyan",
  "white",
] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];
export type Roles = Record<RoleKey, string>;

// Order the roles are laid out as the gallery's full-bleed strip (and the OG
// image / SVG swatches): a terminal palette read left-to-right, dark bg on the
// left, light fg on the right, the six chromatic hues in the middle.
export const ROLE_ORDER: RoleKey[] = [
  "background",
  "black",
  "red",
  "green",
  "yellow",
  "blue",
  "purple",
  "cyan",
  "white",
  "foreground",
];

// Keys accepted in a scheme's optional `display` list (which roles, and in what
// order, form the shown palette). Both the canonical role names and the short
// bg/fg aliases are allowed; everything resolves to a RoleKey.
export const DISPLAY_ALIASES: Record<string, RoleKey> = {
  bg: "background",
  background: "background",
  fg: "foreground",
  foreground: "foreground",
  black: "black",
  red: "red",
  green: "green",
  yellow: "yellow",
  blue: "blue",
  purple: "purple",
  cyan: "cyan",
  white: "white",
};

function displayAlias(key: string): RoleKey | undefined {
  if (!Object.prototype.hasOwnProperty.call(DISPLAY_ALIASES, key)) return undefined;
  return DISPLAY_ALIASES[key];
}

/** The roles shown as the palette: the scheme's `display` list, or all ten. */
export function displayKeys(scheme: { display?: string[] }): RoleKey[] {
  const d = scheme.display;
  if (!d || d.length === 0) return [...ROLE_ORDER];
  const keys: RoleKey[] = [];
  for (const k of d) {
    const role = displayAlias(k);
    if (role) keys.push(role);
  }
  return keys.length ? keys : [...ROLE_ORDER];
}

/** The shown palette as hex, honoring `display` (defaults to {@link ROLE_ORDER}). */
export function roleColors(scheme: { roles: Roles; display?: string[] }): string[] {
  return displayKeys(scheme).map((k) => scheme.roles[k]);
}

export interface Scheme {
  version: 2;
  name: string;
  tags: string[];
  roles: Roles;
  source: "ai" | "manual";
  createdAt: string;
  /** Which roles form the shown palette (keys/aliases). Absent = all ten. */
  display?: string[];
  /** GitHub login of the contributor (owner for the seed set). Optional. */
  author?: string;
  /** Upstream PR number that introduced the scheme. Absent for the seed set. */
  pr?: number;
}

export const SCHEME_VERSION = 2;

export const TAG_RE = /^[a-z0-9][a-z0-9-]*$/;
export const HEX_RE = /^#[0-9a-fA-F]{6}$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// GitHub username: 1-39 chars, alphanumeric or single internal hyphens.
export const GH_LOGIN_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export const NAME_MAX = 80;
export const TAG_MAX = 32;
export const TAGS_MAX = 16;

export interface Ok<T> {
  ok: true;
  value: T;
}
export interface Err {
  ok: false;
  errors: string[];
}
export type Result<T> = Ok<T> | Err;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function checkName(name: unknown, errors: string[]): void {
  if (typeof name !== "string" || name.length < 1 || name.length > NAME_MAX) {
    errors.push(`"name" must be a non-empty string (max ${NAME_MAX} chars)`);
  }
}

function checkTags(tags: unknown, errors: string[]): void {
  if (!Array.isArray(tags) || tags.length < 1 || tags.length > TAGS_MAX) {
    errors.push(`"tags" must be an array of 1-${TAGS_MAX} items`);
    return;
  }
  for (const tag of tags) {
    if (typeof tag !== "string" || !TAG_RE.test(tag) || tag.length > TAG_MAX) {
      errors.push(`tag ${JSON.stringify(tag)} must match ${TAG_RE} (max ${TAG_MAX} chars)`);
    }
  }
}

function checkRoles(roles: unknown, errors: string[]): void {
  if (!isObject(roles)) {
    errors.push(`"roles" must be an object with ${ROLE_KEYS.length} color roles`);
    return;
  }
  for (const key of ROLE_KEYS) {
    const c = roles[key];
    if (typeof c !== "string" || !HEX_RE.test(c)) {
      errors.push(`role "${key}" must be #RRGGBB`);
    }
  }
  for (const key of Object.keys(roles)) {
    if (!(ROLE_KEYS as readonly string[]).includes(key)) {
      errors.push(`unexpected role ${JSON.stringify(key)}`);
    }
  }
}

function checkDisplay(display: unknown, errors: string[]): void {
  if (display === undefined) return;
  if (!Array.isArray(display) || display.length < 2 || display.length > ROLE_KEYS.length) {
    errors.push(`"display" must be an array of 2-${ROLE_KEYS.length} role keys or aliases`);
    return;
  }
  const seen = new Set<RoleKey>();
  for (const k of display) {
    if (typeof k !== "string") {
      errors.push(`display key ${JSON.stringify(k)} is not a valid role`);
      continue;
    }
    const role = displayAlias(k);
    if (!role) {
      errors.push(`display key ${JSON.stringify(k)} is not a valid role`);
    } else if (seen.has(role)) {
      errors.push(`display role ${JSON.stringify(role)} must not be repeated`);
    } else {
      seen.add(role);
    }
  }
}

/** Validate a complete scheme object (the shape stored in schemes/*.json). */
export function validateScheme(input: unknown): Result<Scheme> {
  const errors: string[] = [];
  if (!isObject(input)) {
    return { ok: false, errors: ["expected a JSON object"] };
  }
  if (input.version !== SCHEME_VERSION) errors.push(`"version" must be ${SCHEME_VERSION}`);
  checkName(input.name, errors);
  checkTags(input.tags, errors);
  checkRoles(input.roles, errors);
  checkDisplay(input.display, errors);
  if (input.source !== "ai" && input.source !== "manual") {
    errors.push(`"source" must be "ai" or "manual"`);
  }
  if (typeof input.createdAt !== "string" || !DATE_RE.test(input.createdAt)) {
    errors.push(`"createdAt" must be a YYYY-MM-DD date`);
  }
  if (input.author !== undefined && (typeof input.author !== "string" || !GH_LOGIN_RE.test(input.author))) {
    errors.push(`"author" must be a GitHub login`);
  }
  if (
    input.pr !== undefined &&
    (typeof input.pr !== "number" || !Number.isInteger(input.pr) || input.pr < 1)
  ) {
    errors.push(`"pr" must be a positive integer`);
  }
  // Reject unknown keys (mirrors additionalProperties: false).
  const allowed = new Set(["version", "name", "tags", "roles", "display", "source", "createdAt", "author", "pr"]);
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) errors.push(`unexpected property ${JSON.stringify(key)}`);
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: input as unknown as Scheme };
}

// GitHub repository name rules: letters, digits, '-', '_', '.', max 100 chars,
// and not "." or "..". Used when forking under a user-chosen name.
export const REPO_NAME_RE = /^[A-Za-z0-9._-]+$/;
export const REPO_NAME_MAX = 100;

export function validateRepoName(input: unknown): Result<string> {
  if (typeof input !== "string") return { ok: false, errors: ["repository name must be a string"] };
  const name = input.trim();
  const errors: string[] = [];
  if (!name) {
    errors.push("repository name is required");
  } else {
    if (name.length > REPO_NAME_MAX) errors.push(`repository name must be at most ${REPO_NAME_MAX} characters`);
    if (name === "." || name === "..") errors.push('repository name cannot be "." or ".."');
    if (!REPO_NAME_RE.test(name)) errors.push("only letters, digits, '-', '_' and '.' are allowed");
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: name };
}

/** Filename-safe slug derived from a scheme name (SPEC §6). */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
  return slug || "scheme";
}
