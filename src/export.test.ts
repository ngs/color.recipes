import { describe, it, expect } from "vitest";
import { FORMATS } from "./export.ts";
import type { IndexedScheme } from "./types.ts";
import { TEST_ROLES } from "./testutil.ts";

const scheme: IndexedScheme = {
  slug: "deep-tide",
  version: 2,
  name: "Deep Tide",
  tags: ["ocean"],
  roles: TEST_ROLES,
  source: "ai",
  createdAt: "2026-01-01",
};

const byId = (id: string) => {
  const f = FORMATS.find((x) => x.id === id);
  if (!f) throw new Error(`format ${id} not found`);
  return f;
};

describe("export FORMATS", () => {
  it("offers swatch, code, and editor-theme formats", () => {
    expect(FORMATS.length).toBeGreaterThanOrEqual(20);
    for (const id of ["svg", "aco", "json", "css", "macterm", "vscode", "vim", "nova"]) {
      expect(FORMATS.some((f) => f.id === id)).toBe(true);
    }
  });

  it("json export names by slug", () => {
    expect(byId("json").generate(scheme).filename).toBe("deep-tide.json");
  });

  it("css export embeds the role hex values by name", async () => {
    const { filename, blob } = byId("css").generate(scheme);
    expect(filename).toBe("deep-tide.css");
    const text = await blob.text();
    expect(text).toContain("--deep-tide-background: #04263b;");
    expect(text).toContain("--deep-tide-red: #e06c75;");
  });

  it("vscode theme maps the ANSI roles into terminal colors", async () => {
    const text = await byId("vscode").generate(scheme).blob.text();
    expect(text).toContain('"terminal.ansiRed": "#e06c75"');
    expect(text).toContain('"editor.background": "#04263b"');
  });

  it("neutralizes untrusted scheme names in generated files", async () => {
    // Names are only length-validated, so exports must not let one break markup
    // or a comment (SVG <title>, XML comment "--", CSS "*/").
    const evil: IndexedScheme = { ...scheme, name: "Foo--Bar </title>*/" };
    const svg = await byId("svg").generate(evil).blob.text();
    expect(svg).toContain("&lt;/title&gt;");
    const androidXml = await byId("android").generate(evil).blob.text();
    expect(androidXml).toContain("Foo-Bar"); // "--" collapsed -> valid XML comment
    expect(androidXml).not.toContain("Foo--Bar");
    const css = await byId("css").generate(evil).blob.text();
    expect(css).toContain("* /"); // the name's "*/" is neutralized, not closing the comment early
  });

  it("aco / xcassets are binary and excluded from the copy list", () => {
    expect(byId("aco").binary).toBe(true);
    expect(byId("xcassets").binary).toBe(true);
    expect(byId("xcassets").generate(scheme).filename).toMatch(/\.zip$/);
    const copyable = FORMATS.filter((f) => !f.binary);
    expect(copyable.some((f) => f.id === "aco")).toBe(false);
    expect(copyable.some((f) => f.id === "xcassets")).toBe(false);
  });
});
