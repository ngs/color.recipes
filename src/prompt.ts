// The frozen AI contribution prompt (SPEC §7). Single source of truth, shared by
// the manual copy-prompt UI (Contribution.tsx) and the Firebase AI Logic client
// (ai-logic.ts) so the two can never drift. The AI returns only name/tags/roles;
// the app fills version/source/createdAt and the Worker stamps author/pr.
export const PROMPT_TEMPLATE = `You are a color palette curator. Create ONE editor / terminal color scheme that fits these tags.

Tags: {{tags}}

Return a single JSON object with:
- "name": a short, evocative English name for the scheme.
- "tags": lowercase English tags (include the given tags, add 2-5 more for
  mood / hue / use-case), 5-8 total. Do NOT include 'ai' or 'ai-generated'.
- "roles": an object of #RRGGBB hex colors with EXACTLY these keys:
    "background", "foreground",
    "black", "red", "green", "yellow", "blue", "purple", "cyan", "white"
  It must work as an editor theme: "background" and "foreground" contrast
  strongly; the eight ANSI colors (black…white) are legible on the background
  and clearly distinct in hue (red reddish, green greenish, and so on).

Output ONLY the JSON below. No prose, no markdown code fences, no comments.

{"name":"...","tags":["..."],"roles":{"background":"#......","foreground":"#......","black":"#......","red":"#......","green":"#......","yellow":"#......","blue":"#......","purple":"#......","cyan":"#......","white":"#......"}}`;

export function buildPrompt(tags: string[]): string {
  return PROMPT_TEMPLATE.replace("{{tags}}", tags.join(", ") || "(none)");
}
