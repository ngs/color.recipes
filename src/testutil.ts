// Shared fixtures for the unit tests (roles model). Not imported by app code.
import { deriveRolesFromColors } from "./roles.ts";
import type { IndexedScheme } from "./types.ts";
import type { Roles } from "./validate.ts";

export const TEST_ROLES: Roles = {
  background: "#04263b",
  foreground: "#eef9fc",
  black: "#0b1020",
  red: "#e06c75",
  green: "#98c379",
  yellow: "#e5c07b",
  blue: "#61afef",
  purple: "#c678dd",
  cyan: "#56b6c2",
  white: "#dcdfe4",
};

/** Build an IndexedScheme, deriving roles from a small palette. */
export function schemeFrom(
  slug: string,
  name: string,
  tags: string[],
  colors: string[] = ["#0b1020", "#eef9fc"],
  extra: Partial<IndexedScheme> = {},
): IndexedScheme {
  return {
    slug,
    version: 2,
    name,
    tags,
    roles: deriveRolesFromColors(colors),
    source: "ai",
    createdAt: "2026-01-01",
    ...extra,
  };
}
