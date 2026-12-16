import { SITE_URL } from "./site";

/**
 * Link-sharing to social sites through each site's own share page. The user
 * opens these themselves; nothing is sent until they post on that site.
 *
 * Rulings are not stored, so there is no per-case page to link to: every link
 * points at the site itself and its preview shows the site's generic card.
 * Case content (names, arguments, the verdict) is never added, except the
 * ruling's headline in the X post text when the user ticks the box for it.
 */
export const SHARE_URL = SITE_URL;
export const SHARE_TEXT = "I took my petty dispute to Tiny Courtroom, where a tiny animal judge hands down the ruling.";

export type LinkTarget = "x" | "linkedin" | "facebook";

export const LINK_TARGETS: readonly { id: LinkTarget; label: string }[] = [
  { id: "x", label: "X" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "facebook", label: "Facebook" },
];

/** The X post text: generic unless the user opts in to adding the headline. */
export function xPostText(headline: string | null): string {
  const h = headline?.trim();
  return h ? `“${h}” — my ruling from Tiny Courtroom.` : SHARE_TEXT;
}

export function shareLinkUrl(target: LinkTarget, opts: { headline?: string | null } = {}): string {
  const url = encodeURIComponent(SHARE_URL);
  switch (target) {
    case "x":
      return `https://x.com/intent/post?text=${encodeURIComponent(xPostText(opts.headline ?? null))}&url=${url}`;
    // LinkedIn and Facebook take only a link; any text is ignored, so none is sent.
    case "linkedin":
      return `https://www.linkedin.com/sharing/share-offsite/?url=${url}`;
    case "facebook":
      return `https://www.facebook.com/sharer/sharer.php?u=${url}`;
  }
}
