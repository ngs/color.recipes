// An icon-button dropdown over the export formats, grouped into collapsible
// sections (Swatches / Code / Editor Theme). Used twice in the caption controls:
// "Download" (every format, triggers a download) and "Copy to clipboard" (text
// formats only, copies the snippet). The menu closes on the next outside click;
// pass `confirmIcon` to briefly swap the button icon after a pick.
import { useState, useEffect } from "preact/hooks";
import { Icon, ICONS, type FaIcon } from "./icons.tsx";
import type { ExportFormat } from "./export.ts";

export interface MenuGroup {
  label: string;
  formats: ExportFormat[];
}

export function DownloadMenu({
  icon,
  title,
  variant,
  groups,
  onPick,
  confirmIcon,
}: {
  icon: FaIcon;
  title: string;
  variant: string;
  groups: MenuGroup[];
  onPick: (f: ExportFormat) => void | Promise<void>;
  confirmIcon?: FaIcon;
}) {
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  // Which group sections are expanded; the first opens by default. Lazy init and
  // guard the empty-groups case so we never create an "undefined" key.
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    groups[0] ? { [groups[0].label]: true } : {},
  );

  useEffect(() => {
    if (!open) return;
    const close = (): void => setOpen(false);
    // Defer so the click that opened the menu doesn't immediately close it.
    const id = window.setTimeout(() => document.addEventListener("click", close, { once: true }), 0);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("click", close);
    };
  }, [open]);

  const pick = async (f: ExportFormat): Promise<void> => {
    setOpen(false);
    try {
      await onPick(f);
    } catch {
      return; // e.g. a clipboard write rejected — don't show the confirmation
    }
    if (confirmIcon) {
      setConfirmed(true);
      window.setTimeout(() => setConfirmed(false), 1200);
    }
  };

  const toggleGroup = (label: string): void => setExpanded((e) => ({ ...e, [label]: !e[label] }));

  return (
    <div class={`menu ${variant}`}>
      <button
        type="button"
        class="ctl"
        aria-label={title}
        data-tooltip={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon def={confirmed && confirmIcon ? confirmIcon : icon} />
      </button>
      <ul class={open ? "menu-list menu-grouped" : "menu-list menu-grouped hidden"} role="menu">
        {groups.map((g) => {
          const isOpen = !!expanded[g.label];
          return (
            <li key={g.label} class="menu-group" role="none">
              <button
                type="button"
                class="menu-group-head"
                role="menuitem"
                aria-haspopup="true"
                aria-expanded={isOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleGroup(g.label);
                }}
              >
                <Icon def={ICONS.chevronRight} class={isOpen ? "grp-caret grp-caret--open" : "grp-caret"} />
                {g.label}
              </button>
              <ul class={isOpen ? "menu-sub" : "menu-sub hidden"} role="menu">
                {g.formats.map((f) => (
                  <li
                    key={f.id}
                    role="menuitem"
                    tabIndex={open && isOpen ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      void pick(f);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        void pick(f);
                      }
                    }}
                  >
                    {f.label}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
