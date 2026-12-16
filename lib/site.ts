/** Public facts about the site used for link previews (Open Graph, X/Twitter, LinkedIn). */
export const SITE_URL = "https://tinycourt.com";
export const SITE_NAME = "Tiny Courtroom";
export const SITE_DESCRIPTION =
  "Two people plead their petty argument. A tiny animal judge slams the gavel and issues an absurdly official ruling.";

/** Served from public/og-image.png: a 1200×630 scene from the app with its title logo. */
export const OG_IMAGE = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "Tiny Courtroom: a pixel-art courtroom where Hon. Biscuit, a corgi judge, presides over a plaintiff, a defendant and an animal jury.",
} as const;
