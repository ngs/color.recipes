// Attribution shown in the caption: the contributor's GitHub avatar + profile
// link, and (when the scheme arrived via a pull request) the PR number linking
// to it. Seed schemes have an author but no PR; both are optional.
import type { IndexedScheme } from "./types.ts";
import { Icon, ICONS } from "./icons.tsx";

const UPSTREAM = "ngs/color.recipes";

export function SchemeCredit({ scheme }: { scheme: IndexedScheme }) {
  const { author, pr } = scheme;
  if (!author && !pr) return null;
  return (
    <div class="credit">
      {author && (
        <a class="credit-author" href={`https://github.com/${author}`} target="_blank" rel="noopener">
          <img
            class="credit-avatar"
            src={`https://github.com/${author}.png?size=40`}
            alt=""
            width="18"
            height="18"
            loading="lazy"
          />
          {author}
        </a>
      )}
      {pr !== undefined && (
        <a
          class="credit-pr"
          href={`https://github.com/${UPSTREAM}/pull/${pr}`}
          target="_blank"
          rel="noopener"
          data-tooltip={`Pull request #${pr}`}
        >
          <Icon def={ICONS.code} class="credit-pr-icon" />#{pr}
        </a>
      )}
    </div>
  );
}
