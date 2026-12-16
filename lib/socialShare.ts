import { SITE_URL } from "./site";

/**
 * Sharing a ruling to social sites. Everything starts from a click by the
 * user, and nothing is sent anywhere until they post on the site they chose:
 * the ruling image is rendered on the device, then copied to the clipboard,
 * saved as a file or handed to the device's own share menu.
 *
 * Rulings are not stored, so there is no per-ruling page whose preview could
 * show the ruling. The ruling travels as an image the user attaches, with a
 * ready-made message that names the ruling's headline.
 */
export const SHARE_DOMAIN = new URL(SITE_URL).host;

/** The ready-made post text. The headline may name both parties. */
export function shareMessage(headline: string): string {
  const h = headline.trim();
  return h
    ? `⚖️ The Tiny Court has ruled: “${h}” — settle your own petty dispute at ${SHARE_DOMAIN}`
    : `⚖️ The Tiny Court has ruled — settle your own petty dispute at ${SHARE_DOMAIN}`;
}

export type Platform = "x" | "linkedin" | "facebook" | "instagram";

export const PLATFORMS: readonly { id: Platform; label: string }[] = [
  { id: "x", label: "X" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "facebook", label: "Facebook" },
  { id: "instagram", label: "Instagram" },
];

export const platformLabel = (p: Platform) => PLATFORMS.find((x) => x.id === p)!.label;

/**
 * Where each button takes the user. Only X lets a website fill in a post's
 * text; LinkedIn, Facebook and Instagram open on their own home page, where the
 * user starts a post and adds the copied message and saved image.
 */
export function composeUrl(p: Platform, message: string): string {
  switch (p) {
    case "x":
      return `https://x.com/intent/post?text=${encodeURIComponent(message)}`;
    case "linkedin":
      return "https://www.linkedin.com/feed/";
    case "facebook":
      return "https://www.facebook.com/";
    case "instagram":
      return "https://www.instagram.com/";
  }
}

/**
 * How the ruling reaches the post. The clipboard holds one thing at a time:
 * X already has the message filled in, so the image goes on the clipboard
 * (or is saved where a browser cannot copy images); elsewhere the message
 * goes on the clipboard and the image is saved.
 */
export function sharePlan(p: Platform, canCopyImage: boolean): { copy: "image" | "message" | null; save: boolean } {
  if (p === "x") return canCopyImage ? { copy: "image", save: false } : { copy: null, save: true };
  return { copy: "message", save: true };
}

export interface ShareOutcome {
  copied: "image" | "message" | null;
  saved: boolean;
  opened: boolean;
}

/** What to tell the user after a platform button, so they know the one step left. */
export function shareStatus(p: Platform, o: ShareOutcome): string {
  const label = platformLabel(p);
  const where = o.opened ? `the ${label} tab that opened` : label;
  let text: string;
  if (p === "x") {
    text =
      o.copied === "image"
        ? `Ruling image copied. Paste it (Ctrl+V or ⌘V) into the post in ${where}, then post.`
        : `Ruling image saved. Attach it to the post in ${where}, then post.`;
  } else {
    const start =
      p === "instagram"
        ? "choose Create, pick the saved ruling image"
        : "start a post, add the saved ruling image";
    const caption = p === "instagram" ? "paste the message as the caption" : "paste the message";
    text =
      o.copied === "message"
        ? `Message copied and ruling image saved. In ${where}, ${start} and ${caption}.`
        : `Ruling image saved. In ${where}, ${start}, then copy the message above and paste it in.`;
  }
  return o.opened ? text : `${text} Your browser blocked the new tab; use the link below.`;
}
