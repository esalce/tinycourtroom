import { symAll, type Matrix } from "./palette";

/*
 * Original pixel sprites, stored as data. Moving parts (eyes, mouths, arms,
 * wigs, gavel) are separate matrices layered on top of the body.
 *
 * Litigants use two override codes: "h" = hair, "q" = clothing colour.
 */

export const LITIGANT_BODY: Matrix = symAll([
  "....kkkk",
  "..kkhhhh",
  ".khhhhhh",
  "khhhhhhh",
  "khhhssss",
  "khhsssss",
  "ksssssss",
  "ksssssss",
  "ksaassss",
  "ksssssss",
  ".kssssss",
  "..kkkkkk",
  "...kqqqq",
  "..kqqqqc",
  ".kqqqqqc",
  ".kqqqqqq",
  ".kqqqqqq",
  ".kqqqqqq",
  "..kqqqqq",
  "..ktttttt".slice(0, 8),
  "..ktttkk",
  "..kttk..",
  "..kkkk..",
]);
export const LITIGANT_BODY_Y = 0;

/** Bow for the plaintiff, cowlick for the defendant, drawn over the hair. */
export const LITIGANT_BOW: Matrix = ["kk.kk", "kpkpk", ".kkk."];
export const LITIGANT_COWLICK: Matrix = ["..k", ".kh", "kh."];

export const LITIGANT_EYES: Matrix = symAll(["....kk..", "....wk..", "....kk.."]);
export const LITIGANT_EYES_Y = 5;
export const LITIGANT_MOUTH_CLOSED: Matrix = symAll([".......k"]);
export const LITIGANT_MOUTH_OPEN: Matrix = symAll([".......k", "......kr"]);
export const LITIGANT_MOUTH_Y = 9;
export const LITIGANT_ARM: Matrix = ["kqk", "kqk", "kqk", "kqk", "ksk", "kkk"];
export const LITIGANT_ARM_Y = 13;

/* ---------------------------------- Judges --------------------------------- */

const ROBE = [
  "....kbbbbccc",
  "..kkbbbbbccc",
  ".kbbbbbbbbcc",
  "kbbbbbbbbbcc",
  "kbbbbbbbbbbb",
  "kbbbbbbbbbbb",
  "kbbbbbbbbbbb",
  "kbbbbbbbbbbb",
];

export interface JudgeSprite {
  body: Matrix;
  eyes: Matrix;
  eyesY: number;
  mouth: Matrix;
  mouthOpen: Matrix;
  mouthY: number;
  /** Paw colour code for the gavel hand. */
  paw: string;
  /** Vertical offset for the wig, in sprite pixels. */
  wigY: number;
}

const EYES_24 = symAll([".......kk...", ".......wk...", ".......kk..."]);

export const JUDGE_SPRITES: Record<"biscuit" | "mittens" | "ribbit", JudgeSprite> = {
  biscuit: {
    body: symAll([
      "..kk........",
      ".kook.......",
      ".kooak......",
      ".kooaakkkkkk",
      ".koooooooooc",
      "kooooooooocc",
      "kooooooooocc",
      "kooooooooocc",
      "kooooooocccc",
      "kaaoooccccck",
      "kooooccccccc",
      ".koocccccccc",
      "..kkcccccccc",
      "....kkkkkkkk",
      ...ROBE,
    ]),
    eyes: EYES_24,
    eyesY: 6,
    mouth: symAll(["..........k.", "...........k"]),
    mouthOpen: symAll(["..........kk", "..........ka"]),
    mouthY: 10,
    paw: "o",
    wigY: -3,
  },
  mittens: {
    body: symAll([
      ".k..........",
      ".kk.........",
      ".kgk........",
      ".kgak.......",
      ".kgaakkkkkkk",
      ".kggggggggdg",
      "kggggggggggg",
      "kggggggggggg",
      "kggggggggggg",
      "kggggggwwwaa",
      "kggggggwwwww",
      ".kgggggwwwww",
      "..kkggggwwww",
      "....kkkkkkkk",
      ...ROBE,
    ]),
    eyes: symAll([".......kk...", ".......yk...", ".......kk..."]),
    eyesY: 6,
    mouth: symAll(["..........k.", "...........k"]),
    mouthOpen: symAll(["..........kk", "..........ka"]),
    mouthY: 10,
    paw: "g",
    wigY: -1,
  },
  ribbit: {
    body: symAll([
      "..kkkkk.....",
      ".kfwwwfk....",
      ".kfwwwfk....",
      ".kfwwwfkkkkk",
      ".kffffffffff",
      "kfffffffffff",
      "kfffffffffff",
      "kfaaffffffff",
      "kfffffffffff",
      "kfffffffffff",
      "kfffffeeeeee",
      ".kffeeeeeeee",
      "..kkeeeeeeee",
      "....kkkkkkkk",
      ...ROBE,
    ]),
    eyes: symAll(["....kk......", "....wk......"]),
    eyesY: 2,
    mouth: symAll(["...kkkkkkkkk"]),
    mouthOpen: symAll(["...kkkkkkkkk", "....kaaaaaaa", ".....kkkkkkk"]),
    mouthY: 8,
    paw: "f",
    wigY: -5,
  },
};

export const WIG: Matrix = symAll([
  "....kkkkkkkk",
  "..kkcckcckcc",
  ".kcckcckcckc",
  "kcckcckcckcc",
  "kckkkkkkkkkk",
  "kcck........",
  "kckk........",
  "kcck........",
  ".kk.........",
]);

/** Gavel, drawn upright. The judge's paw grips the bottom of the handle. */
export const GAVEL: Matrix = [
  ".kkkkkkkkk.",
  "kynnnnnnnyk",
  "kynnnnnnnyk",
  ".kkkkkkkkk.",
  "....kok....",
  "....kok....",
  "....kok....",
  "....kok....",
  "....kok....",
  "....kkk....",
];
export const PAW = (c: string): Matrix => [`.kkk.`, `k${c}${c}${c}k`, `k${c}${c}${c}k`, `.kkk.`];

/* ---------------------------------- Jurors --------------------------------- */

export const JURORS: { name: string; matrix: Matrix }[] = [
  {
    name: "bunny",
    matrix: symAll([".kk..", ".kak.", ".kak.", ".kckk", "kcccc", "kckcc", "kccca", ".kccc", "..kkk"]),
  },
  {
    name: "duck",
    matrix: symAll(["..kkk", ".kyyy", "kyyyy", "kykyy", "kyyoo", "kyyoo", ".kyyy", "..kkk"]),
  },
  {
    name: "mouse",
    matrix: symAll(["kk...", "kak..", "kakkk", ".kggg", "kgkgg", "kggga", ".kggg", "..kkk"]),
  },
  {
    name: "bear",
    matrix: symAll([".kk..", "knnkk", "knnnn", "knknn", "knnoo", "knnok", ".knnn", "..kkk"]),
  },
  {
    name: "pig",
    matrix: symAll(["kk...", "kpkkk", "kpppp", "kpkpp", "kppaa", "kppak", ".kppp", "..kkk"]),
  },
  {
    name: "chick",
    matrix: symAll(["...kk", "..kyy", ".kyyy", "kykyy", "kyyyo", "kyyyy", ".kyyy", "..kkk"]),
  },
];

/* --------------------------------- Effects --------------------------------- */

export const PUDDLE = (c: string): Matrix => [
  `...kkkkkkkkkk...`,
  `.kk${c.repeat(10)}kk.`,
  `k${c.repeat(4)}w${c.repeat(9)}k`,
  `.kk${c.repeat(10)}kk.`,
  `...kkkkkkkkkk...`,
];

export const PAPER: Matrix = ["kkkkk", "kcccck".slice(0, 5), "kckkc", "kcccc", "kckkc", "kkkkk"];

export const CLOUD: Matrix = [
  "....wwww......",
  "..wwwwwwww.ww.",
  ".wwwwwwwwwwwww",
  "wwwwwwwwwwwwww",
  ".ccccccccccccc",
];
