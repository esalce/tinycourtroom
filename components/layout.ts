export type Orientation = "landscape" | "portrait";

export interface Pt {
  x: number;
  y: number;
}
export interface Rect extends Pt {
  w: number;
  h: number;
}

export interface SceneLayout {
  orientation: Orientation;
  W: number;
  H: number;
  floorY: number;
  window: Rect;
  flags: [Pt, Pt];
  scales: Pt;
  judge: Pt;
  bench: Rect;
  nameplate: Rect;
  gavel: Pt;
  jury: Rect;
  plaintiff: Pt;
  plaintiffStand: Rect;
  defendant: Pt;
  defendantStand: Rect;
  bubbleP: Rect;
  bubbleD: Rect;
  /** The judge's monologue from the bench, above the judge's head. */
  bubbleJ: Rect;
  dialog: Rect;
  /** Smaller dialog that leaves the sleeping judge visible. */
  errorDialog: Rect;
  banner: Rect;
  reveal: Rect;
}

/** Character sprites are drawn at 2 logical pixels per sprite pixel. */
export const CHAR_PX = 2;
export const LITIGANT_SIZE = { w: 16 * CHAR_PX, h: 23 * CHAR_PX };
export const JUDGE_SIZE = { w: 24 * CHAR_PX, h: 22 * CHAR_PX };
export const JUROR_OFFSETS = {
  back: [8, 36, 64],
  front: [16, 44, 72],
};

export const LAYOUTS: Record<Orientation, SceneLayout> = {
  landscape: {
    orientation: "landscape",
    W: 320,
    H: 180,
    floorY: 118,
    window: { x: 236, y: 10, w: 66, h: 46 },
    flags: [
      { x: 100, y: 22 },
      { x: 210, y: 22 },
    ],
    scales: { x: 148, y: 4 },
    judge: { x: 136, y: 46 },
    bench: { x: 108, y: 84, w: 104, h: 50 },
    nameplate: { x: 126, y: 96, w: 68, h: 13 },
    gavel: { x: 186, y: 58 },
    jury: { x: 4, y: 90, w: 94, h: 30 },
    plaintiff: { x: 42, y: 100 },
    plaintiffStand: { x: 28, y: 134, w: 60, h: 42 },
    defendant: { x: 246, y: 100 },
    defendantStand: { x: 232, y: 134, w: 60, h: 42 },
    bubbleP: { x: 4, y: 4, w: 128, h: 54 },
    bubbleD: { x: 188, y: 4, w: 128, h: 54 },
    bubbleJ: { x: 16, y: 2, w: 288, h: 30 },
    dialog: { x: 92, y: 4, w: 136, h: 172 },
    errorDialog: { x: 52, y: 92, w: 216, h: 84 },
    banner: { x: 30, y: 54, w: 260, h: 36 },
    reveal: { x: 30, y: 26, w: 260, h: 58 },
  },
  portrait: {
    orientation: "portrait",
    W: 180,
    H: 320,
    floorY: 206,
    window: { x: 124, y: 8, w: 48, h: 40 },
    flags: [
      { x: 20, y: 56 },
      { x: 150, y: 56 },
    ],
    scales: { x: 78, y: 4 },
    judge: { x: 66, y: 46 },
    bench: { x: 38, y: 84, w: 104, h: 50 },
    nameplate: { x: 56, y: 96, w: 68, h: 13 },
    gavel: { x: 116, y: 58 },
    jury: { x: 43, y: 170, w: 94, h: 30 },
    plaintiff: { x: 20, y: 252 },
    plaintiffStand: { x: 6, y: 286, w: 60, h: 34 },
    defendant: { x: 128, y: 252 },
    defendantStand: { x: 114, y: 286, w: 60, h: 34 },
    bubbleP: { x: 6, y: 166, w: 168, h: 44 },
    bubbleD: { x: 6, y: 166, w: 168, h: 44 },
    bubbleJ: { x: 6, y: 138, w: 168, h: 44 },
    dialog: { x: 4, y: 4, w: 172, h: 244 },
    errorDialog: { x: 6, y: 142, w: 168, h: 136 },
    banner: { x: 6, y: 104, w: 168, h: 40 },
    reveal: { x: 6, y: 92, w: 168, h: 70 },
  },
};

/**
 * Whether a resize should re-fit the stage. While someone types on a touch
 * screen, the on-screen keyboard shrinks only the visible height; re-fitting
 * then would shrink the courtroom, and on a phone flip it to the landscape
 * layout, mid-sentence. So the fit is kept while typing, and the browser
 * scrolls to the field instead. A change of width (the phone was turned) still
 * re-fits, and so does the first fit.
 */
export function shouldRefit(typingOnTouch: boolean, fittedWidth: number | null, width: number): boolean {
  return !typingOnTouch || fittedWidth === null || fittedWidth !== width;
}

/** Pick orientation and the largest scale that fits, so the stage fills the screen. */
export function fitStage(availW: number, availH: number): { orientation: Orientation; scale: number } {
  const orientation: Orientation = availW >= availH ? "landscape" : "portrait";
  const { W, H } = LAYOUTS[orientation];
  const raw = Math.min(availW / W, availH / H);
  // Snap to whole numbers when that costs almost nothing; otherwise fill exactly.
  const whole = Math.floor(raw);
  const scale = whole >= 2 && whole / raw > 0.97 ? whole : Math.max(1, Math.floor(raw * 100) / 100);
  return { orientation, scale };
}
