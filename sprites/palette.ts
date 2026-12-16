/** Scene palette. The first nine match the CSS tokens in globals.css. */
export const PALETTE = {
  ink: "#2B1B3D",
  plum: "#5B3A78",
  wood: "#B5653A",
  woodLight: "#E39B5A",
  cream: "#FFF3D6",
  pink: "#FF8FA8",
  mint: "#7FDDBE",
  gold: "#FFC94A",
  red: "#D9364F",
  // Sprite-only extras
  white: "#FFFFFF",
  skin: "#F9C9A0",
  blush: "#FFB3C4",
  grey: "#A99CBC",
  greyDark: "#7C6C93",
  frog: "#6CC26A",
  frogLight: "#C4EE8E",
  robe: "#3B2752",
  plumDark: "#46295F",
  woodDark: "#8A4728",
  sky: "#8FD3F4",
} as const;

/** Single-character codes used in sprite matrices. "." is transparent. */
export const CODES: Record<string, string> = {
  k: PALETTE.ink,
  l: PALETTE.plum,
  n: PALETTE.wood,
  o: PALETTE.woodLight,
  c: PALETTE.cream,
  p: PALETTE.pink,
  m: PALETTE.mint,
  y: PALETTE.gold,
  r: PALETTE.red,
  w: PALETTE.white,
  s: PALETTE.skin,
  a: PALETTE.blush,
  g: PALETTE.grey,
  d: PALETTE.greyDark,
  f: PALETTE.frog,
  e: PALETTE.frogLight,
  b: PALETTE.robe,
  t: PALETTE.plumDark,
  u: PALETTE.woodDark,
};

export type Matrix = readonly string[];

/** Build a symmetric row from its left half. */
export const sym = (half: string) => half + [...half].reverse().join("");
export const symAll = (halves: string[]): Matrix => halves.map(sym);
