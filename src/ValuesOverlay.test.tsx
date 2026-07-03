import { describe, it, expect, beforeEach } from "vitest";
import { render, fireEvent } from "@testing-library/preact";
import { ValuesOverlay } from "./ValuesOverlay.tsx";
import { selectedSpace } from "./state.ts";
import { FORMATTERS } from "./color.ts";
import type { IndexedScheme } from "./types.ts";
import { TEST_ROLES } from "./testutil.ts";

const scheme: IndexedScheme = {
  slug: "a",
  version: 2,
  name: "Alpha",
  tags: ["x"],
  roles: TEST_ROLES,
  source: "ai",
  createdAt: "2026-01-01",
};

beforeEach(() => {
  selectedSpace.value = "hex";
});

describe("ValuesOverlay", () => {
  it("shows the selected space's value per role and switches via the dropdown", async () => {
    const { container } = render(<ValuesOverlay scheme={scheme} />);
    // Columns: swatch, role name, value.
    const values = () => [...container.querySelectorAll("table td:nth-child(3)")].map((c) => c.textContent);
    expect(values().length).toBe(10);
    // ROLE_ORDER leads with background and ends with foreground.
    expect(values()[0]).toBe("#04263b");
    expect(values()[9]).toBe("#eef9fc");

    const select = container.querySelector("select.spaces-select") as HTMLSelectElement;
    await fireEvent.change(select, { target: { value: "rgb" } });
    expect(selectedSpace.value).toBe("rgb");
    expect(values()[0]).toBe(FORMATTERS.rgb("#04263b"));
  });
});
