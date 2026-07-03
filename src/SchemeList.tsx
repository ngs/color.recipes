// The scheme browser: a grid of every scheme in the current (tag-filtered) set,
// opened by clicking the "{n} schemes" counter. Each card previews the ten-role
// palette strip; clicking one jumps the gallery to it.
import { useEffect, useRef } from "preact/hooks";
import type { IndexedScheme } from "./types.ts";
import { roleColors } from "./validate.ts";
import { Icon, ICONS } from "./icons.tsx";

export function SchemeList({
  schemes,
  current,
  onPick,
  onClose,
}: {
  schemes: IndexedScheme[];
  current: IndexedScheme;
  onPick: (s: IndexedScheme) => void;
  onClose: () => void;
}) {
  // Close on Escape. Hold onClose in a ref so the listener registers once —
  // Gallery passes a new inline arrow each render, which would otherwise churn
  // the keydown listener while the overlay is open.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div class="scheme-list" role="dialog" aria-modal="true" aria-label="All schemes">
      <div class="scheme-list-bar">
        <span class="scheme-list-title">
          {schemes.length} scheme{schemes.length === 1 ? "" : "s"}
        </span>
        <button type="button" class="ctl" aria-label="Close" data-tooltip="Close" onClick={onClose}>
          <Icon def={ICONS.xmark} />
        </button>
      </div>
      <div class="scheme-grid">
        {schemes.map((s) => (
          <button
            key={s.slug}
            type="button"
            class={s.slug === current.slug ? "scheme-card scheme-card--active" : "scheme-card"}
            onClick={() => onPick(s)}
          >
            <span class="scheme-card-strip">
              {roleColors(s).map((hex, i) => (
                <span key={i} style={{ background: hex }} />
              ))}
            </span>
            <span class="scheme-card-name">{s.name}</span>
            <span class="scheme-card-tags">{s.tags.slice(0, 4).join(" · ")}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
