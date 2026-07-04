import { describe, it, expect } from "vitest";
import { Ajv } from "ajv";
import schemeSchema from "../schema/scheme.schema.json";
import { validateScheme, validateRepoName, slugify, roleColors, displayKeys, ROLE_ORDER } from "./validate.ts";
import { completeScheme } from "./roles.ts";
import { TEST_ROLES } from "./testutil.ts";

describe("validate", () => {
  it("validateScheme requires the full roles shape (v2) and rejects bad fields", () => {
    const base = {
      version: 2,
      name: "X",
      tags: ["a"],
      roles: TEST_ROLES,
      source: "ai",
      createdAt: "2026-01-01",
    };
    expect(validateScheme(base).ok).toBe(true);
    expect(validateScheme({ ...base, author: "ngs", pr: 12 }).ok).toBe(true);
    expect(validateScheme({ ...base, version: 1 }).ok).toBe(false);
    expect(validateScheme({ ...base, extra: 1 }).ok).toBe(false);
    expect(validateScheme({ ...base, createdAt: "01-01-2026" }).ok).toBe(false);
    expect(validateScheme({ ...base, roles: { ...TEST_ROLES, red: "nope" } }).ok).toBe(false);
    const { red: _red, ...missing } = TEST_ROLES;
    expect(validateScheme({ ...base, roles: missing }).ok).toBe(false);
    expect(validateScheme({ ...base, pr: 0 }).ok).toBe(false);
  });

  it("completeScheme accepts the roles shape and legacy colors, lowercasing hex", () => {
    const fromRoles = completeScheme({ name: " Deep Tide ", tags: ["ocean"], roles: TEST_ROLES }, "2026-01-01");
    expect(fromRoles.ok).toBe(true);
    if (fromRoles.ok) {
      expect(fromRoles.value.name).toBe("Deep Tide");
      expect(fromRoles.value.roles.background).toBe("#04263b");
      expect(fromRoles.value.source).toBe("ai");
      expect(fromRoles.value.version).toBe(2);
    }
    const fromColors = completeScheme(
      { name: "Legacy", tags: ["x"], colors: ["#04263B", "#EEF9FC", "#e06c75"] },
      "2026-01-01",
    );
    expect(fromColors.ok).toBe(true);
    if (fromColors.ok) expect(Object.keys(fromColors.value.roles).length).toBe(10);
  });

  it("completeScheme fills a partial roles object from the supplied hues", () => {
    const fromPartial = completeScheme(
      { name: "Half", tags: ["x"], roles: { background: "#04263B", foreground: "#EEF9FC" } },
      "2026-01-01",
    );
    expect(fromPartial.ok).toBe(true);
    if (fromPartial.ok) {
      // The two supplied roles are preserved (lowercased); the other eight are derived.
      expect(Object.keys(fromPartial.value.roles).length).toBe(10);
      expect(fromPartial.value.roles.background).toBe("#04263b");
      expect(fromPartial.value.roles.foreground).toBe("#eef9fc");
    }
    // Fewer than two valid hexes can't seed a palette.
    expect(completeScheme({ name: "One", tags: ["x"], roles: { background: "#04263b" } }, "2026-01-01").ok).toBe(false);
  });

  it("completeScheme rejects junk", () => {
    expect(completeScheme({ name: "", tags: [], roles: {} }, "2026-01-01").ok).toBe(false);
    expect(completeScheme("nope", "2026-01-01").ok).toBe(false);
    expect(completeScheme({ name: "X", tags: ["a"] }, "2026-01-01").ok).toBe(false);
  });

  it("display limits and orders the shown palette (keys/aliases)", () => {
    const base = {
      version: 2,
      name: "X",
      tags: ["a"],
      roles: TEST_ROLES,
      source: "ai",
      createdAt: "2026-01-01",
    };
    // No display -> all ten roles in ROLE_ORDER (bg first, fg last).
    expect(roleColors(base).length).toBe(10);
    expect(displayKeys({})).toEqual(ROLE_ORDER);
    expect(displayKeys({})).not.toBe(ROLE_ORDER);
    // A display list -> just those roles, in order; bg/fg aliases resolve.
    const scheme = { ...base, display: ["bg", "red", "fg"] };
    expect(validateScheme(scheme).ok).toBe(true);
    expect(displayKeys(scheme)).toEqual(["background", "red", "foreground"]);
    expect(roleColors(scheme)).toEqual([TEST_ROLES.background, TEST_ROLES.red, TEST_ROLES.foreground]);
    // Invalid keys / too short / duplicate resolved roles are rejected.
    expect(validateScheme({ ...base, display: ["bg", "nope"] }).ok).toBe(false);
    expect(validateScheme({ ...base, display: ["BG", "red"] }).ok).toBe(false);
    expect(validateScheme({ ...base, display: ["__proto__", "red"] }).ok).toBe(false);
    expect(validateScheme({ ...base, display: ["bg", "background"] }).ok).toBe(false);
    const tooShort = validateScheme({ ...base, display: ["bg"] });
    expect(tooShort.ok).toBe(false);
    if (!tooShort.ok) expect(tooShort.errors).toContain('"display" must be an array of 2-10 role keys or aliases');

    const validateJson = new Ajv().compile(schemeSchema);
    expect(validateJson({ ...base, display: ["bg", "background"] })).toBe(false);
    expect(validateJson({ ...base, display: ["fg", "foreground"] })).toBe(false);
  });

  it("validateRepoName enforces GitHub name rules", () => {
    expect(validateRepoName("color.recipes").ok).toBe(true);
    expect(validateRepoName("bad name!").ok).toBe(false);
    expect(validateRepoName("..").ok).toBe(false);
    expect(validateRepoName("").ok).toBe(false);
  });

  it("slugify is filename-safe", () => {
    expect(slugify("Deep Tide!")).toBe("deep-tide");
    expect(slugify("  ---  ")).toBe("scheme");
  });
});
