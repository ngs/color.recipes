import { describe, it, expect } from "vitest";
import { render, fireEvent } from "@testing-library/preact";
import { Contribution } from "./Contribution.tsx";

describe("Contribution", () => {
  it("renders the zero-match panel with the tag-filled prompt", () => {
    const { container, getByText } = render(<Contribution tags={["ocean"]} />);
    expect(getByText("No matching scheme yet")).toBeTruthy();
    expect(container.querySelector("pre.prompt-box")?.textContent).toContain("Tags: ocean");
  });

  it("previews valid pasted JSON and rejects invalid", async () => {
    const { container } = render(<Contribution tags={["ocean"]} />);
    const ta = container.querySelector("textarea") as HTMLTextAreaElement;
    const json = JSON.stringify({
      name: "Deep Tide",
      tags: ["ocean", "blue", "calm"],
      roles: {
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
      },
    });
    // Typing/pasting into the textarea previews live (no separate Preview button).
    await fireEvent.input(ta, { target: { value: json } });
    // The ten role colors are previewed as swatches.
    expect(container.querySelectorAll(".preview-swatches > div").length).toBe(10);
    expect(container.querySelector(".notice")?.className).toContain("ok");

    // Test that 'ai' and 'ai-generated' tags are stripped
    const jsonWithAiTags = JSON.stringify({
      name: "AI Tide",
      tags: ["ocean", "ai", "ai-generated"],
      roles: JSON.parse(json).roles,
    });
    await fireEvent.input(ta, { target: { value: jsonWithAiTags } });
    expect(container.querySelector(".notice")?.className).toContain("ok");
    // Verify tags are displayed without 'ai' tags
    const noticeText = container.querySelector(".notice")?.textContent || "";
    expect(noticeText).toContain("ocean");
    expect(noticeText).not.toContain("ai,");
    expect(noticeText).not.toContain(" ai-generated");
    
    // Test error when all tags are stripped out
    const jsonOnlyAiTags = JSON.stringify({
      name: "Only AI",
      tags: ["ai", "ai-generated"],
      roles: JSON.parse(json).roles,
    });
    await fireEvent.input(ta, { target: { value: jsonOnlyAiTags } });
    expect(container.querySelector(".notice")?.className).toContain("error");
    expect(container.querySelector(".notice")?.textContent).toContain("Scheme must have at least one valid tag");

    await fireEvent.input(ta, { target: { value: "{ not json" } });
    expect(container.querySelector(".notice")?.className).toContain("error");
  });
});
