import { describe, it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/preact";
import { DownloadMenu, type MenuGroup } from "./DownloadMenu.tsx";
import type { ExportFormat } from "./export.ts";
import { ICONS } from "./icons.tsx";

const fmt = (id: string, label: string): ExportFormat => ({
  id,
  label,
  generate: () => ({ filename: `${id}.txt`, blob: new Blob([id]) }),
});

const groups: MenuGroup[] = [
  { label: "Swatches", formats: [fmt("svg", "SVG")] },
  { label: "Code", formats: [fmt("json", "JSON"), fmt("css", "CSS")] },
];

describe("DownloadMenu", () => {
  it("opens, toggles groups, and invokes onPick", async () => {
    const onPick = vi.fn();
    const { container, getByText, getByLabelText } = render(
      <DownloadMenu icon={ICONS.download} title="Download" variant="down" groups={groups} onPick={onPick} />,
    );

    const list = container.querySelector(".menu-list") as HTMLElement;
    const subs = (): HTMLElement[] => [...container.querySelectorAll<HTMLElement>(".menu-sub")];

    // Starts closed.
    expect(list.classList.contains("hidden")).toBe(true);

    // Open it: the first group is expanded by default, the rest collapsed.
    await fireEvent.click(getByLabelText("Download"));
    expect(list.classList.contains("hidden")).toBe(false);
    expect(subs()[0].classList.contains("hidden")).toBe(false); // Swatches
    expect(subs()[1].classList.contains("hidden")).toBe(true); // Code

    // Expanding a collapsed group reveals its items.
    await fireEvent.click(getByText("Code"));
    expect(subs()[1].classList.contains("hidden")).toBe(false);

    // Picking a format calls onPick with that format and closes the menu.
    await fireEvent.click(getByText("JSON"));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect((onPick.mock.calls[0][0] as ExportFormat).id).toBe("json");
    expect(list.classList.contains("hidden")).toBe(true);
  });

  it("renders with no groups without creating an undefined key", () => {
    const { container } = render(
      <DownloadMenu icon={ICONS.download} title="Download" variant="down" groups={[]} onPick={() => {}} />,
    );
    expect(container.querySelector(".menu-list")).toBeTruthy();
    expect(container.querySelectorAll(".menu-group").length).toBe(0);
  });
});
