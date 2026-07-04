// Zero-match contribution flow (SPEC §1, §7): copy the AI prompt -> paste the
// returned JSON -> normalize + preview -> GitHub login -> fork + PR via the
// Worker. The app fills version/source/createdAt; the AI returns only
// name/tags/roles.
import { Fragment } from "preact";
import type { ComponentChildren } from "preact";
import { useState, useEffect, useMemo, useRef, useCallback } from "preact/hooks";
import { validateRepoName, slugify, displayKeys, type Scheme, type RoleKey } from "./validate.ts";
import { completeScheme } from "./roles.ts";
import { readableText } from "./color.ts";
import { activeTags, navMode, setUrl, applyTheme } from "./state.ts";
import { buildPrompt } from "./prompt.ts";
import { Icon, ICONS } from "./icons.tsx";

const DEFAULT_FORK = "color.recipes"; // upstream repo name; the default fork name

/** Strip markdown code fences and surrounding prose, then JSON.parse (SPEC §7). */
function parsePasted(raw: string): unknown {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  if (!text.startsWith("{")) {
    const brace = text.match(/\{[\s\S]*\}/);
    if (brace) text = brace[0];
  }
  return JSON.parse(text);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Normalize pasted text into a complete, validated scheme. Accepts the new
 *  `roles` shape (partial roles are completed) or a legacy `colors` array. */
function normalize(raw: string): { scheme: Scheme; errors?: undefined } | { scheme?: undefined; errors: string[] } {
  let parsed: unknown;
  try {
    parsed = parsePasted(raw);
  } catch (e) {
    return { errors: [`Could not parse JSON: ${(e as Error).message}`] };
  }
  const result = completeScheme(parsed, today());
  if (!result.ok) return { errors: result.errors };
  
  const scheme = { ...result.value };
  if (Array.isArray(scheme.tags)) {
    scheme.tags = scheme.tags.filter(t => typeof t === "string" && t.toLowerCase() !== "ai-generated" && t.toLowerCase() !== "ai");
    if (scheme.tags.length === 0) {
      return { errors: ["Scheme must have at least one valid tag (excluding 'ai' / 'ai-generated')"] };
    }
  }
  return { scheme };
}

// ---------- fork API ----------
interface ForkCheck {
  valid: boolean;
  exists?: boolean;
  available?: boolean;
  isOurFork?: boolean;
  isUpstream?: boolean;
  errors?: string[];
}

interface ForkOwner {
  login: string;
  type: string;
  avatarUrl: string;
  canCreate?: boolean;
}

async function fetchOwners(): Promise<{ login: string; owners: ForkOwner[] }> {
  const res = await fetch("/api/fork/owners");
  if (!res.ok) throw new Error("could not list fork owners");
  return (await res.json()) as { login: string; owners: ForkOwner[] };
}

async function checkForkTarget(owner: string, name: string): Promise<ForkCheck> {
  const res = await fetch(
    `/api/fork/check?owner=${encodeURIComponent(owner)}&name=${encodeURIComponent(name)}`,
  );
  return (await res.json().catch(() => ({ valid: false, errors: ["check failed"] }))) as ForkCheck;
}

// GitHub-style fork-destination picker: choose owner + name with live
// availability/reuse status. Calls onChoose with the target, or onCancel.
function ForkPicker({
  login,
  owners,
  onChoose,
  onCancel,
}: {
  login: string;
  owners: ForkOwner[];
  onChoose: (target: { owner: string; name: string }) => void;
  onCancel: () => void;
}) {
  const [owner, setOwner] = useState(owners[0]?.login ?? login);
  const [name, setName] = useState(DEFAULT_FORK);
  const [status, setStatus] = useState("");
  const [okLabel, setOkLabel] = useState("Create fork & open PR");
  const [okDisabled, setOkDisabled] = useState(true);
  const seqRef = useRef(0);
  const timerRef = useRef<number | undefined>(undefined);

  const recheck = useCallback(async (ownerVal: string, nameVal: string): Promise<void> => {
    const mine = ++seqRef.current;
    const local = validateRepoName(nameVal);
    if (!local.ok) {
      setStatus(local.errors.join("; "));
      setOkDisabled(true);
      return;
    }
    setStatus("Checking availability…");
    setOkDisabled(true);
    const r = await checkForkTarget(ownerVal, local.value);
    if (mine !== seqRef.current) return; // superseded by a newer check
    const target = `${ownerVal}/${local.value}`;
    if (!r.valid) {
      setStatus((r.errors ?? ["invalid name"]).join("; "));
      setOkDisabled(true);
    } else if (r.available) {
      setStatus(`Will create ${target}`);
      setOkLabel("Create fork & open PR");
      setOkDisabled(false);
    } else if (r.isOurFork || r.isUpstream) {
      setStatus(`Will reuse ${target}`);
      setOkLabel("Open PR");
      setOkDisabled(false);
    } else {
      setStatus(`${target} already exists — choose another name or owner`);
      setOkDisabled(true);
    }
  }, []);

  // Initial check, and an immediate re-check whenever the owner changes.
  useEffect(() => {
    void recheck(owner, name);
  }, [owner]);

  return (
    <div class="fork-prompt">
      <label>Fork destination — choose an account or organization</label>
      <div class="fork-row">
        <select class="fork-owner" value={owner} onChange={(e) => setOwner((e.target as HTMLSelectElement).value)}>
          {owners.map((o) => {
            const suffix =
              o.login === login ? " (you)" : o.canCreate === false ? " (insufficient permission)" : "";
            return (
              <option key={o.login} value={o.login} disabled={o.canCreate === false}>
                {o.login}
                {suffix}
              </option>
            );
          })}
        </select>
        <span class="fork-slash">/</span>
        <input
          type="text"
          class="fork-input"
          value={name}
          onInput={(e) => {
            const v = (e.target as HTMLInputElement).value;
            setName(v);
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = window.setTimeout(() => void recheck(owner, v), 250);
          }}
        />
      </div>
      <div class="row">
        <button
          class="btn btn-primary"
          disabled={okDisabled}
          onClick={() => {
            const local = validateRepoName(name);
            if (local.ok) onChoose({ owner, name: local.value });
          }}
        >
          {okLabel}
        </button>
        <button class="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <div class="fork-status">{status}</div>
    </div>
  );
}

export function Contribution({ tags }: { tags: string[] }) {
  // Zero-match flow owns the URL while shown (no scheme on screen).
  useEffect(() => {
    setUrl("", activeTags.peek(), navMode.value === "push");
    navMode.value = "replace";
  }, []);

  const tagKey = tags.join(",");
  const prompt = useMemo(() => buildPrompt(tags), [tagKey]);
  const [copied, setCopied] = useState(false);
  const [paste, setPaste] = useState("");
  const [current, setCurrent] = useState<Scheme | undefined>(undefined);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; node: ComponentChildren } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [opened, setOpened] = useState(false);
  const [fork, setFork] = useState<{ login: string; owners: ForkOwner[] } | null>(null);

  // AI Logic State
  const [generating, setGenerating] = useState(false);
  const ranAiRef = useRef("");
  const aiRequestSeq = useRef(0);
  const swatchRefMap = useRef<Partial<Record<RoleKey, HTMLInputElement | null>>>({});

  const renderPreview = (text: string): void => {
    const result = normalize(text);
    if (result.errors) {
      setCurrent(undefined);
      setNotice({ kind: "error", node: result.errors.map((e, i) => <div key={i}>• {e}</div>) });
      return;
    }
    const s = result.scheme;
    setCurrent(s);
    setNotice({
      kind: "ok",
      node: (
        <Fragment>
          <strong>{s.name}</strong> — {s.tags.join(", ")}
          <br />
          <small>schemes/{slugify(s.name)}.json</small>
          <br />
          <small>
            bg {s.roles.background} · fg {s.roles.foreground}
          </small>
        </Fragment>
      ),
    });
  };

  // Run client-side Firebase AI Logic (browser -> Firebase AI Logic -> Gemini).
  // The heavy Firebase SDK is loaded on demand via dynamic import so the gallery
  // bundle stays light; the returned name/tags/roles is validated by renderPreview.
  const runAiLogic = async (): Promise<void> => {
    if (tags.length === 0) return;
    if (ranAiRef.current === tagKey) return;
    ranAiRef.current = tagKey;
    const requestId = ++aiRequestSeq.current;
    const isActiveRequest = () => aiRequestSeq.current === requestId && activeTags.peek().join(",") === tagKey;

    setGenerating(true);
    setNotice(null);
    // Keep existing preview and text when regenerating to prevent layout height collapsing glitch
    if (!current) {
      setCurrent(undefined);
      setPaste("");
    }

    try {
      const { generateScheme } = await import("./ai-logic.ts");
      const data = await generateScheme(tags);
      if (!isActiveRequest()) return;

      const jsonStr = JSON.stringify(data, null, 2);
      setPaste(jsonStr);
      renderPreview(jsonStr);
    } catch (e) {
      if (!isActiveRequest()) return;
      ranAiRef.current = ""; // Reset to allow retrying
      const msg = e instanceof Error ? e.message : String(e);
      setNotice({
        kind: "error",
        node: `AI Generation failed: ${msg}. You can still copy the prompt below and run it manually.`,
      });
    } finally {
      if (isActiveRequest()) setGenerating(false);
    }
  };

  // Generation is explicit (the "(Re)Generate" button below) — not automatic on
  // tag change. Only clear the preview when there are no tags left to act on.
  useEffect(() => {
    aiRequestSeq.current++;
    ranAiRef.current = "";
    setGenerating(false);
    if (tags.length === 0) {
      setCurrent(undefined);
      setPaste("");
      setNotice(null);
    }
  }, [tagKey]);

  // Retint the whole UI chrome with the previewed scheme (like the gallery does),
  // so generating or editing colors updates the on-screen palette live.
  useEffect(() => {
    if (!current) return;
    const rafId = requestAnimationFrame(() => {
      applyTheme(current);
    });
    return () => cancelAnimationFrame(rafId);
  }, [current]);

  const copy = async (): Promise<void> => {
    await navigator.clipboard?.writeText(prompt);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const updateRoleColor = (role: RoleKey, newHex: string) => {
    if (!current) return;
    const updatedRoles = { ...current.roles, [role]: newHex };
    const updatedScheme: Scheme = { ...current, roles: updatedRoles };
    setCurrent(updatedScheme);

    // Sync textarea text
    setPaste(
      JSON.stringify(
        {
          name: updatedScheme.name,
          tags: updatedScheme.tags,
          ...(updatedScheme.display ? { display: updatedScheme.display } : {}),
          roles: updatedScheme.roles,
        },
        null,
        2,
      ),
    );

    setNotice({
      kind: "ok",
      node: (
        <Fragment>
          <strong>{updatedScheme.name}</strong> — {updatedScheme.tags.join(", ")}
          <br />
          <small>schemes/{slugify(updatedScheme.name)}.json (Modified)</small>
          <br />
          <small>
            bg {updatedScheme.roles.background} · fg {updatedScheme.roles.foreground}
          </small>
        </Fragment>
      ),
    });
  };

  const handleSwatchClick = (role: RoleKey) => {
    const input = swatchRefMap.current[role];
    if (input) {
      input.click();
    }
  };

  const beginSubmit = async (): Promise<void> => {
    if (!current) return;
    setSubmitting(true);
    try {
      const me = await fetch("/api/auth/me");
      if (me.status === 401) {
        const ret = encodeURIComponent(location.pathname + location.hash);
        location.href = `/api/auth/login?return_to=${ret}`;
        return;
      }
      const { login, owners } = await fetchOwners();
      setFork({ login, owners });
    } catch (e) {
      setNotice({ kind: "error", node: `Submit failed: ${(e as Error).message}` });
      setSubmitting(false);
    }
  };

  const finishSubmit = async (target: { owner: string; name: string }): Promise<void> => {
    setFork(null);
    if (!current) {
      setSubmitting(false);
      return;
    }
    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheme: current, forkOwner: target.owner, forkName: target.name }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok) throw new Error(data.error || `Submit failed (${res.status})`);
      setNotice({
        kind: "ok",
        node: (
          <Fragment>
            Pull request opened:{" "}
            <a href={data.url} target="_blank" rel="noopener">
              {data.url}
            </a>
          </Fragment>
        ),
      });
      setOpened(true);
    } catch (e) {
      setNotice({ kind: "error", node: `Submit failed: ${(e as Error).message}` });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div class="panel">
      <h1>No matching scheme yet</h1>
      <p>
        {tags.length
          ? `Nothing matches ${tags.map((t) => `“${t}”`).join(" + ")}.`
          : "Search by tag above, or contribute a new scheme below."}
      </p>

      {/* Collapsible Prompt Accordion */}
      <details class="prompt-accordion">
        <summary class="prompt-summary">
          <span>Need manual generation? Copy prompt for Claude / ChatGPT</span>
          <span class="accordion-chevron">
            <Icon def={ICONS.chevronDown} />
          </span>
        </summary>
        <div class="block prompt-accordion-content">
          <label>Copy this prompt and run it in your own AI (e.g. Claude)</label>
          <pre class="prompt-box">{prompt}</pre>
          <div class="row">
            <button class="btn btn-primary" onClick={copy}>
              {copied ? (
                <Fragment>
                  Copied <Icon def={ICONS.check} />
                </Fragment>
              ) : (
                "Copy prompt"
              )}
            </button>
          </div>
        </div>
      </details>

      <div class={["block", generating && "is-generating"].filter(Boolean).join(" ")} style="position: relative;">
        {generating && (
          <div class="ai-logic-overlay" role="status" aria-live="polite">
            <div class="ai-logic-generating animate-pulse">
              <div class="spinner-ring" aria-hidden="true" />
              <span>Generating color recipe with Firebase AI Logic...</span>
            </div>
          </div>
        )}
        <label>JSON Data</label>
        <textarea
          placeholder={'{"name":"…","tags":["…"],"roles":{"background":"#……","foreground":"#……"}}'}
          value={paste}
          disabled={generating}
          onInput={(e) => {
            const v = (e.target as HTMLTextAreaElement).value;
            setPaste(v);
            if (!v.trim()) {
              setCurrent(undefined);
              setNotice(null);
            } else if (current || v.trim()) {
              renderPreview(v);
            }
          }}
        />
        <div class="row">
          {tags.length > 0 && (
            <button
              class={["btn", !current && "btn-primary"].filter(Boolean).join(" ")}
              disabled={generating}
              onClick={() => { ranAiRef.current = ""; void runAiLogic(); }}
            >
              {generating ? "Generating…" : current ? "Regenerate with AI Logic" : "Generate with AI Logic"}
            </button>
          )}
          {current && (
            <button class="btn btn-primary" disabled={submitting || opened || generating} onClick={beginSubmit}>
              {opened ? (
                <Fragment>
                  Opened <Icon def={ICONS.check} />
                </Fragment>
              ) : submitting ? (
                "Submitting…"
              ) : (
                <Fragment>
                  <Icon def={ICONS.github} /> Log in &amp; open PR
                </Fragment>
              )}
            </button>
          )}
        </div>

        {current && (
          <div class={["preview-edit-container", generating && "is-generating"].filter(Boolean).join(" ")}>
            <label class="swatches-adjust-label">Adjust colors with the color picker:</label>
            <div class="preview-swatches editable">
              {displayKeys(current).map((role) => {
                const hex = current.roles[role];
                return (
                  <div
                    role="button"
                    tabIndex={generating ? -1 : 0}
                    key={role}
                    class="swatch-picker-container"
                    title={`${role}: ${hex}`}
                    aria-label={`Edit ${role} color ${hex}`}
                    style={`background:${hex};color:${readableText(hex)}`}
                    onClick={() => {
                      if (!generating) handleSwatchClick(role);
                    }}
                    onKeyDown={(e) => {
                      if (generating) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSwatchClick(role);
                      }
                    }}
                  >
                    <span class="swatch-role-label">{role}</span>
                    <input
                      ref={(el) => {
                        swatchRefMap.current[role] = el;
                      }}
                      type="color"
                      disabled={generating}
                      tabIndex={-1}
                      class="swatch-color-input"
                      value={hex}
                      onClick={(e) => e.stopPropagation()}
                      onInput={(e) => {
                        const newHex = (e.target as HTMLInputElement).value;
                        updateRoleColor(role, newHex);
                      }}
                    />
                    <span class="swatch-color-value">{hex}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {notice && <div class={`notice ${notice.kind}`}>{notice.node}</div>}
        {fork && (
          <ForkPicker
            login={fork.login}
            owners={fork.owners}
            onChoose={(t) => void finishSubmit(t)}
            onCancel={() => {
              setFork(null);
              setSubmitting(false);
            }}
          />
        )}
      </div>
    </div>
  );
}
