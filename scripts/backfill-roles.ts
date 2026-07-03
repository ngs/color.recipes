// One-shot migration: convert the pre-roles seed schemes (version 1, `colors`)
// to the roles model (version 2). Roles are derived from the old palette; the PR
// number is read from the commit that ADDED the file (squash-merge subjects end
// with "(#N)"); the seed set is authored by the repo owner. Idempotent: files
// already at version 2 are left untouched. Run: `tsx scripts/backfill-roles.ts`
// (pass `--write` to apply; otherwise it only reports).

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { deriveRolesFromColors } from "../src/roles.ts";
import { validateScheme, ROLE_KEYS, type Roles } from "../src/validate.ts";

const UPSTREAM = "ngs/color.recipes";
const OWNER = "ngs"; // fallback author for the directly-committed seed set
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const schemesDir = join(root, "schemes");
const write = process.argv.includes("--write");

/** PR number from the commit that first added the file, if it came via a PR. */
function prNumber(file: string): number | undefined {
  const out = execFileSync("git", ["log", "--diff-filter=A", "--format=%s", "--", `schemes/${file}`], {
    cwd: root,
    encoding: "utf8",
  }).trim();
  if (!out) return undefined;
  const subject = out.split("\n").pop() ?? ""; // earliest add
  const m = subject.match(/\(#(\d+)\)\s*$/);
  return m ? Number(m[1]) : undefined;
}

/** The GitHub login that opened the PR (may not be the repo owner). */
function prAuthor(pr: number): string | undefined {
  try {
    const login = execFileSync("gh", ["api", `repos/${UPSTREAM}/pulls/${pr}`, "--jq", ".user.login"], {
      cwd: root,
      encoding: "utf8",
    }).trim();
    return login || undefined;
  } catch {
    return undefined; // gh missing / offline — fall back to the owner
  }
}

/** roles object with keys in canonical order (stable, readable diffs). */
function orderRoles(roles: Roles): Roles {
  const out = {} as Roles;
  for (const key of ROLE_KEYS) out[key] = roles[key];
  return out;
}

const files = readdirSync(schemesDir).filter((f) => f.endsWith(".json")).sort();
let migrated = 0;
let skipped = 0;
const errors: string[] = [];

for (const file of files) {
  const path = join(schemesDir, file);
  const old = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  if (old.version === 2 && old.roles) {
    skipped++;
    continue;
  }
  const colors = old.colors;
  if (!Array.isArray(colors)) {
    errors.push(`${file}: no colors array to derive from`);
    continue;
  }
  const roles = orderRoles(deriveRolesFromColors(colors as string[]));
  const pr = prNumber(file);
  // A PR'd scheme is authored by whoever opened the PR (not necessarily the
  // owner); the directly-committed seed set is the owner's.
  const author = pr !== undefined ? (prAuthor(pr) ?? OWNER) : OWNER;
  const next: Record<string, unknown> = {
    version: 2,
    name: old.name,
    tags: old.tags,
    roles,
    source: old.source,
    createdAt: old.createdAt,
    author,
  };
  if (pr !== undefined) next.pr = pr;

  const result = validateScheme(next);
  if (!result.ok) {
    errors.push(`${file}: ${result.errors.join("; ")}`);
    continue;
  }
  migrated++;
  console.log(`  ${file}: v2 roles${pr ? ` (pr #${pr})` : ""}`);
  if (write) writeFileSync(path, JSON.stringify(next, null, 2) + "\n");
}

console.log(
  `\nbackfill-roles: ${migrated} to migrate, ${skipped} already v2, ${errors.length} error(s)` +
    (write ? " — WRITTEN" : " — dry run (pass --write to apply)"),
);
for (const e of errors) console.error(`  - ${e}`);
if (errors.length) process.exit(1);
