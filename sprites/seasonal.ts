import { symAll, type Matrix } from "./palette";
import type { ThemeId } from "@/lib/themes";

/*
 * Seasonal pixel art: character accessories and room decorations for the
 * five themes. Everything here is original and drawn with the shared ink
 * outline. Extra colour codes live in SEASON_COLORS; pass them (merged with
 * any per-sprite overrides) as PixelSprite's `colors` prop.
 */

/** Extra colour codes used only by seasonal sprites. */
export const SEASON_COLORS: Record<string, string> = {
  G: "#3E9E5A", // pine / leaf green
  H: "#24663B", // dark green
  O: "#E0862B", // pumpkin orange
  R: "#B8402B", // rust
  T: "#F4CE8F", // straw / sand
  I: "#C9E2F5", // snow shade
  B: "#6FC3F0", // light blue
  Q: "#2FC4D6", // sea teal
  S: "#E4E9F5", // silver
  D: "#8A93B0", // dark silver
  C: "#4FF0FF", // neon cyan
  M: "#FF4FA3", // neon magenta
  Y: "#FFE45C", // neon yellow
  V: "#B26BFF", // violet / lilac
  // recolourable slots: frame, lens, present box/lid/ribbon
  F: "#2B1B3D",
  L: "#3B4A7A",
  P: "#D9364F",
};

/** Frame (F) and lens (L) colours for the two sunglasses themes. */
export const SHADES_COLORS: Partial<Record<ThemeId, Record<string, string>>> = {
  summer: { ...SEASON_COLORS, F: "#2B1B3D", L: "#2F3F78" },
  disco: { ...SEASON_COLORS, F: "#FFE45C", L: "#FF4FA3" },
};

/* ------------------------------ Judge (24 wide) ----------------------------- */
/* Hats are positioned relative to the wig's top-left, in sprite pixels. */

export const JUDGE_SANTA: Matrix = [
  "...................kkk..",
  "..................kwwwk.",
  "..................kwwck.",
  "................kkkwwwk.",
  "..............kkrk.kkk..",
  "...........kkrrrk.......",
  "........kkkrrrrrrk......",
  ".....kkkrrrrrrrrrrk.....",
  "...kkrrrrrrrrrrrrrrk....",
  "..krrrrrrrrrrrrrrrrrk...",
  ".kwcwwwwcwwwwwcwwwwcwwk.",
  ".kwwwwwwwwwwwwwwwwwwwwk.",
  "..kkkkkkkkkkkkkkkkkkkk..",
];

export const JUDGE_CROWN: Matrix = symAll([
  "..pp....VV..",
  ".pyyp..VyyV.",
  ".pyypGGVyyVG",
  "..ppG.GGVVGG",
]);

export const JUDGE_BEANIE: Matrix = symAll([
  "..........kk",
  ".........kcc",
  ".........kcc",
  ".......kkkkk",
  ".....kkOOOOO",
  "....kOOOOOOO",
  "...kOOROOORO",
  "..kOOOOOOOOO",
  ".kRRRRRRRRRR",
  ".kOOOOOOOOOO",
  "kROROROROROR",
  "kORORORORORO",
  "kkkkkkkkkkkk",
]);

/** Sunglasses for the round-faced judges (eyes at columns 7-8). */
export const JUDGE_SHADES: Matrix = [
  "...kkkkkkkkkkkkkkkkkk...",
  "....FwLLLFkkkkFwLLLF....",
  "....FLLLLF....FLLLLF....",
  ".....FFFF......FFFF.....",
];
/** Sunglasses for Ribbit, whose eyes sit on top of the head (columns 4-5). */
export const JUDGE_SHADES_FROG: Matrix = [
  "..kkkkkkkkkkkkkkkkkkkk..",
  "..FwLLLF........FwLLLF..",
  "..FLLLLF........FLLLLF..",
  "...FFFF..........FFFF...",
];

/* ----------------------------- Litigants (16) ------------------------------ */

export const LIT_SANTA: Matrix = [
  "...........kk...",
  "..........kwwk..",
  ".........kkwwk..",
  "........krrkk...",
  "......kkrrrk....",
  "....kkrrrrrrk...",
  "..kkrrrrrrrrrk..",
  ".kwwcwwwwcwwwwk.",
  ".kkkkkkkkkkkkkk.",
];

export const LIT_CROWN: Matrix = symAll([
  "..pp...w",
  ".pyypGwy",
  ".pyypGwy",
  "..ppG..w",
]);

export const LIT_BEANIE: Matrix = symAll([
  ".......k",
  "......kc",
  "....kkkk",
  "...kOOOO",
  "..kOOROO",
  ".kOOOOOO",
  ".kRRRRRR",
  "kROROROR",
  "kkkkkkkk",
]);

export const LIT_SCARF: Matrix = [
  "..kkkkkkkkkkkk..",
  ".kOROROROROROk..",
  "..kkkkkkkOROk...",
  "........kOROk...",
  "........kOROk...",
  "........kTTTk...",
  "........k.k.k...",
];

export const LIT_SHADES: Matrix = [
  "..kkkkkkkkkkkk..",
  "...FwLLFFwLLF...",
  "...FLLLFFLLLF...",
  "....FFF..FFF....",
];


/** Disco hair puff, coloured with the litigant's hair code h. 24 wide, drawn at x -4, y -8. */
export const LIT_AFRO: Matrix = [
  ".......kkkkkkkkkk.......",
  ".....kkhhhhhhhhhhkk.....",
  "....khhhhhhhhhhhhhhk....",
  "..kkhhhwwhhhhhhhhhhhkk..",
  ".khhhhwhhhhhhhhhhhhhhhk.",
  ".khhhhhhhhhhhhhhhhhhhhk.",
  "khhhhhhhhhhhhhhhhhhhhhhk",
  "khhhhhhhhhhhhhhhhhhhhhhk",
  "khhhhhhhhhhhhhhhhhhhhhhk",
  "khhhhhhhhhhhhhhhhhhhhhhk",
  "khhhhhhhhhhhhhhhhhhhhhhk",
  "khhhhhhhhhhhhhhhhhhhhhhk",
  "khhhhhhh........hhhhhhhk",
  "khhhhhk..........khhhhhk",
  "khhh................hhhk",
  ".kkh................hkk.",
];

/* ------------------------------- Jurors (10) ------------------------------- */

export const JUROR_SANTA: Matrix = [
  "....kk....",
  "...kwwk...",
  "...krrkk..",
  "..krrrrk..",
  ".krrrrrrk.",
  "kwwcwwcwwk",
  "kkkkkkkkkk",
];

export const JUROR_CROWN: Matrix = [
  ".p..ww..p.",
  "pypwyywpyp",
  ".pG.ww.Gp.",
];

export const JUROR_BEANIE: Matrix = [
  "....kk....",
  "...kcck...",
  "..kOOOOk..",
  ".kOOOOOOk.",
  "kRRRRRRRRk",
  "kROROROROk",
  "kkkkkkkkkk",
];

export const JUROR_SHADES: Matrix = [
  "kkkkkkkkkk",
  "FwLF..FwLF",
  ".FF....FF.",
];

/** Stocking hung on the bench. */
export const STOCKING: Matrix = [
  "kkkkk.",
  "kwcwk.",
  "kwwwk.",
  "krrrk.",
  "krGrk.",
  "krrrkk",
  "krrrrk",
  ".kkkk.",
];

/* ------------------------------ Room decor -------------------------------- */
/** Holly wreath with a red bow. G/H greens, r berries. */
export const WREATH: Matrix = [
  ".......kkkkk.......",
  ".....kkGGGHGkk.....",
  "...kkGHGGrGGGHkk...",
  "..kGGHGGGHGGGHGGk..",
  "..kGGHGGGGGGHGGGk..",
  ".kGGrGGGkkkGGGGHGk.",
  ".kGGHGGk...kGGrGGk.",
  "kGGGGGk.....kGHGGGk",
  "kGHHGk.......kGGGHk",
  "kGGGGk.......kGGHGk",
  "kGHGGk.......kGGHGk",
  "kGGGGkk.....kkGGGGk",
  ".kGrGkrkk.kkrkGHGk.",
  ".kGGHkrrrkrrrkGrGk.",
  "..kGGkrrkrkrrkHGk..",
  "..kHGkkkkrkkkkGGk..",
  "...kkGHGkrkGHHkk...",
  ".....kkkrkrkkk.....",
  ".......kkkkk.......",
];

/** Holiday tree on a little red stand. e/G/H greens. */
export const XMAS_TREE: Matrix = [
  "...............k..............",
  "..............kyk.............",
  "...........kkkyyykkk..........",
  "...........kyyywyyyk..........",
  "............kyyyyyk...........",
  ".............kyyyk............",
  "............kyykyyk...........",
  "............kkeGkkk...........",
  "............keGGHk............",
  "............keGGGk............",
  "...........keGGGHGk...........",
  "...........keGGGGHk...........",
  "...........keGGGHGk...........",
  "..........keGGGGGHGk..........",
  "..........keGGGGHGHk..........",
  "..........keGGGGGHGk..........",
  ".........keGGGGGHGHGk.........",
  ".........keGGGGGGHGHk.........",
  "........keGGGGGGHGHGHk........",
  "........keGGGGGGGHGHGk........",
  "........keGGGGGGHGHGHk........",
  ".......kwwGwwGwwGwwHwwk.......",
  "........kkkeGGGGHGHkkk........",
  "..........keGGGGGHGk..........",
  ".........keGGGGGHGHGk.........",
  ".........keGGGGGGHGHk.........",
  "........keGGGGGGHGHGHk........",
  ".......keGGGGGGGGHGHGHk.......",
  ".......keGGGGGGGHGHGHGk.......",
  "......keGGGGGGGGGHGHGHGk......",
  ".....keGGGGGGGGGHGHGHGHGk.....",
  ".....keGGGGGGGGGGHGHGHGHk.....",
  "....keGGGGGGGGGGHGHGHGHGHk....",
  "....kwwGwwGwwGwwGwwHwwGwwk....",
  ".....kkkkkkkeGGGHGkkkkkkk.....",
  "...........keGGGGHk...........",
  "..........keGGGGHGHk..........",
  ".........keGGGGGGHGHk.........",
  "........keGGGGGGHGHGHk........",
  "........keGGGGGGGHGHGk........",
  ".......keGGGGGGGHGHGHGk.......",
  "......keGGGGGGGGGHGHGHGk......",
  ".....keGGGGGGGGGHGHGHGHGk.....",
  "....keGGGGGGGGGGGHGHGHGHGk....",
  "....keGGGGGGGGGGHGHGHGHGHk....",
  "...keGGGGGGGGGGGGHGHGHGHGHk...",
  "..keGGGGGGGGGGGGHGHGHGHGHGHk..",
  ".keGGGGGGGGGGGGGGHGHGHGHGHGHk.",
  ".keGGGGGGGGGGGGGHGHGHGHGHGHGk.",
  "kewwGwwGwwGwwGwwGwwHwwGwwHwwGk",
  ".kkkkkkkkkkknnuuuukkkkkkkkkkk.",
  "...........knnuuuuk...........",
  "...........knnuuuuk...........",
  "........kkkknnuuuukkkk........",
  ".......kyyyyyyyyyyyyyyk.......",
  ".......kyyyyyyyyyyyyyyk.......",
  ".......krrrrrrrrrrrrrrk.......",
  ".......kryyyyyyyyyyyyrk.......",
  ".......krrrrrrrrrrrrrrk.......",
  ".......krrrrrrrrrrrrrrk.......",
  ".......krrrrrrrrrrrrrrk.......",
  "........kkkkkkkkkkkkkk........",
];

/** Tree lights, first set (blinks against set B). */
export const XMAS_LIGHTS_A: Matrix = [
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  ".............rr...............",
  ".............rw...............",
  "..............................",
  "..............................",
  "..............................",
  "................BB............",
  "................Bw............",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "................ww............",
  "................wy............",
  "..............................",
  "..............................",
  "..............................",
  ".............yy...............",
  ".............yw...............",
  "..............................",
  "..............................",
  "..............................",
  "................pp............",
  "................pw............",
  "..............................",
  "..............................",
  "..............................",
  ".............rr...............",
  ".............rw...............",
  "..............................",
  "..............................",
  "..............................",
  "....BB..........ww............",
  "....Bw..........wy............",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
];

/** Tree lights, second set. */
export const XMAS_LIGHTS_B: Matrix = [
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..........yy..................",
  "..........yw..................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..........pp..................",
  "..........pw..................",
  "..............................",
  "..............................",
  "..............................",
  ".......rr..........BB.........",
  ".......rw..........Bw.........",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  ".......ww..........yy.........",
  ".......wy..........yw.........",
  "..............................",
  "..............................",
  "..............................",
  "..........pp..........rr......",
  "..........pw..........rw......",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
  "..............................",
];

/** Gift box. P box, L lid, Q ribbon (recolor per gift). */
export const PRESENT_BIG: Matrix = [
  ".......kQkkQk.......",
  "......kQQkkQQk......",
  ".kkkkkkkkQQkkkkkkkk.",
  "kLLLLLLLLQQLLLLLLLLk",
  "kLLLLLLLLQQLLLLLLLLk",
  ".kPPPPPPPQQPPPPPPPk.",
  ".kPPPPPPPQQPPPPPPPk.",
  ".kPPPPPPPQQPPPPPPPk.",
  ".kPPPPPPPQQPPPPPPPk.",
  ".kPPPPPPPQQPPPPPPPk.",
  ".kPPPPPPPQQPPPPPPPk.",
  ".kPPPPPPPQQPPPPPPPk.",
  ".kPPPPPPPQQPPPPPPPk.",
  ".kPPPPPPPQQPPPPPPPk.",
  ".kPPPPPPPQQPPPPPPPk.",
  "..kkkkkkkkkkkkkkkk..",
];

/** Small gift box. */
export const PRESENT_SMALL: Matrix = [
  "....kQkkQk.....",
  "...kQQkkQQk....",
  ".kkkkkQQkkkkkk.",
  "kLLLLLQQLLLLLLk",
  "kLLLLLQQLLLLLLk",
  ".kPPPPQQPPPPPk.",
  ".kPPPPQQPPPPPk.",
  ".kPPPPQQPPPPPk.",
  ".kPPPPQQPPPPPk.",
  ".kPPPPQQPPPPPk.",
  ".kPPPPQQPPPPPk.",
  "..kkkkkkkkkkk..",
];

/** Indoor snowman with a top hat and scarf. I = snow shade. */
export const SNOWMAN: Matrix = [
  "................",
  ".....kkkkkk.....",
  ".....kkkkkk.....",
  ".....kkkkkk.....",
  ".....kkkkkk.....",
  "...kkkkkkkkkk...",
  "....kwwwwwIk....",
  "...kwwwwwwIIk...",
  "...kwwkwwkIIk...",
  "..kwwwwwwwIIIk..",
  "...kwwwwOOIIk...",
  "...kwwwwwwIIk...",
  "....kwwwwwIkk...",
  "...krrrrrrrrrk..",
  "...krrrrrrrrrk..",
  "..kwwwwwwwrrIk..",
  ".kwwwwwwwwrrIIk.",
  ".kwwwwwwwwrrIIk.",
  ".kwwwwwwkwIIIIk.",
  ".kwwwwwwwwIIIIk.",
  ".kwwwwwwwwIIIIk.",
  ".kwwwwwwkwIIIIk.",
  ".kwwwwwwwwIIIIk.",
  "..kwwwwwwwIIIk..",
  "...kwwwwwwIIk...",
  "....kkwwwwkk....",
];

/** Disco mirror ball. S/D silver tiles. */
export const MIRROR_BALL: Matrix = [
  "......kkkkk......",
  "....kkDDSSDkk....",
  "...kDDSSDDSSDk...",
  "..kSDDSSDDSSDDk..",
  ".kDDSwwDSSDDSSDk.",
  ".kDDSwDDSSDDSSDk.",
  "kDSSDDSSDDSSDDSSk",
  "kDSSDDSSDDSSDDSSk",
  "kSDDSSDDSSDDSSDDk",
  "kSDDSSDDSSDDSSDDk",
  "kDSSDDSSDDSwDDSSk",
  ".kSSDDSSDDSSDDSk.",
  ".kDDSSDDSSDDSSDk.",
  "..kDSSDDSSDDSSk..",
  "...kDDSSDDSSDk...",
  "....kkSSDDSkk....",
  "......kkkkk......",
];

/** Red and white life ring. */
export const LIFE_RING: Matrix = [
  ".....kkkkkkkk.....",
  "....kwwwwwwwwk....",
  "...kwwwwwwwwwwk...",
  "..kwwwwwwwwwwwrk..",
  ".krrwwwwwwwwwrrrk.",
  "krrrrwwkkkkwrrrrrk",
  "krrrrrk....krrrrrk",
  "krrrrk......krrrrk",
  "krrrrk......krrrrk",
  "krrrrk......krrrrk",
  "krrrrk......krrrrk",
  "krrrrrk....krrrrrk",
  "krrrrrwkkkkwwrrrrk",
  ".krrrwwwwwwwwwrrk.",
  "..krwwwwwwwwwwwk..",
  "...kwwwwwwwwwwk...",
  "....kwwwwwwwwk....",
  ".....kkkkkkkk.....",
];

/** Striped beach ball. */
export const BEACH_BALL: Matrix = [
  ".....kkkkkk.....",
  "...kkwwwwwwkk...",
  "..krrwwwwwwBBk..",
  ".krrrwwwwwwBBBk.",
  ".krrwwwwwwBBBBk.",
  "krrrwrrwwBBBBBBk",
  "krrrrrwwwwBBBBBk",
  "krrrrrwwwwBBBBBk",
  "kOOOOOwwwwyyyyyk",
  "kOOOOOwwwwyyyyyk",
  "kOOOOOOwwyyyyyyk",
  ".kOOOOwwwwyyyyk.",
  ".kOOOwwwwwwyyyk.",
  "..kOOwwwwwwyyk..",
  "...kkwwwwwwkk...",
  ".....kkkkkk.....",
];

/** Sand bucket with a spade. */
export const BUCKET: Matrix = [
  "............kuuk..",
  "............kuuk..",
  "............kuuk..",
  "............kuuk..",
  "............kuuk..",
  "..kkkkkkkkkkkuuk..",
  ".kBBBBBBBBBBBuuk..",
  ".kBBBBBBBBBBBuuk..",
  ".kQQQQQQQQQQQuuk..",
  ".kQQQQQQQQQQQuuk..",
  "..kQQQQQQQQQQuuk..",
  "..kyyyyyyyyySSSSk.",
  "..kQQQQQQQQQSSSSk.",
  "..kQQQQQQQQQSSSSk.",
  "..kQQQQQQQQQSSSSk.",
  "..kQQQQQQQQQSSSSk.",
  "..kQQQQQQQQQQkkk..",
  "...kkkkkkkkkk.....",
];

/** Potted palm: pot and trunk. */
export const PALM_POT: Matrix = [
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "..............kkkk..............",
  ".............konnnk.............",
  ".............konnnk.............",
  ".............kuuuuk.............",
  "..............konnnk............",
  "..............konnnk............",
  "..............kuuuuk............",
  "..............konnnk............",
  "..............konnnk............",
  "..............kuuuuk............",
  "...............konnnk...........",
  "...............konnnk...........",
  "...............kuuuuk...........",
  "...............konnnk...........",
  "...............konnnk...........",
  "...............kuuuuk...........",
  "...............konnnk...........",
  "...............konnnk...........",
  "...............kuuuuk...........",
  "...............konnnk...........",
  "...............konnnk...........",
  "...............kuuuuk...........",
  "...............konnnk...........",
  "...............konnnk...........",
  "...............kuuuuk...........",
  "..............konnnk............",
  "..............konnnk............",
  "..............kuuuuk............",
  "..............konnnk............",
  "..............konnnk............",
  "..............kuuuuk............",
  ".............konnnk.............",
  "........kkkkkkonnnkkkkkk........",
  ".......kRRRRRRRRRRRRRRRRk.......",
  ".......kRRRRRRRRRRRRRRRRk.......",
  ".......kRRRRRRRRRRRRRRRRk.......",
  "........kOOOOOOOOOOOOOOk........",
  "........kORRRRRRRRRRRROk........",
  "........kOOOOOOOOOOOOOOk........",
  "........kOOOOOOOOOOOOOOk........",
  "........kOOOOOOOOOOOOOOk........",
  "........kOOOOOOOOOOOOOOk........",
  "........kOOOOOOOOOOOOOOk........",
  "........kOOOOOOOOOOOOOOk........",
  ".........kkkkkkkkkkkkkk.........",
];

/** Palm fronds, drawn separately so they can sway. */
export const PALM_FRONDS: Matrix = [
  "........................................",
  "........................................",
  "........................................",
  ".....................k..................",
  ".............kkkkk..kGkkkkkk............",
  "...........kkGGGGGkkGHkGGGGGkk..........",
  "..........kGGGGGGGuuuuuGGGGGGGk.........",
  "..........kkHHHHHHuuuuuHHHHHHkk.........",
  "........kkGGGGHHHGuuuuuGHHHGGGGkk.......",
  "......kkGGGGGHHHGGGnknGGGHHHGGGGGkk.....",
  "....kkGGGGHHHHHGGGkknkkGGGHHHHHGGGGkk...",
  "...kGGGGHHHHkkGGGHk.k.kHGGGkkHHHHGGGGk..",
  "...kGHkHHHkkkGGGHk.....kHGGGkkkHHHkHGk..",
  "..kGHk.kkk.kGGHHHk.....kHHHGGk.kkk.kHGk.",
  "...kk.....kGGHHHk.......kHHHGGk.....kk..",
  "..........kGGHkk.........kkHGGk.........",
  ".........kGGHk.............kHGGk........",
  "........kGGHHk.............kHHGGk.......",
  "........kGkkk...............kkkGk.......",
  ".......kGk.....................kGk......",
  "........k.......................k.......",
  "........................................",
  "........................................",
  "........................................",
];

/** Pumpkin. */
export const PUMPKIN: Matrix = [
  ".......kGGk.......",
  ".......kGGHk......",
  "......kkGGkk......",
  "...kkkOOGGOOkkk...",
  "..kRyyOOOOOOOORk..",
  ".kOROOOOOOOOOOROk.",
  "kOOROOOOOOOOOOROk.",
  "kOOROOOOOOOOOOROk.",
  "kOOROOOOOOOOOOROk.",
  "kOOROOOOOOOOOOROk.",
  ".kOROOOOOOOOOOROk.",
  "..kROOOOOOOOOORk..",
  "...kkkOOOOOOkkk...",
];

/** Small pumpkin. */
export const PUMPKIN_SMALL: Matrix = [
  "....kGGk.....",
  "....kGGHk....",
  "....kGGkk....",
  "..kkOGGOOkk..",
  ".kOROOOOOROk.",
  "kOOROOOOOROk.",
  "kOOROOOOOROk.",
  "kOOROOOOOROk.",
  ".kOROOOOOROk.",
  "..kkOOOOOkk..",
];

/** Hay bale tied with twine. */
export const HAY_BALE: Matrix = [
  ".kkykkkkkkkykkkkkykkkkkkkkykkkk.",
  "kyyyyyyyRRyyyyyyyyyyyyRRyyyyyyyk",
  "kTTTTTTTRRoyTTTTTTTTToRRyTTTTTTk",
  "kTTTTTTTRRTTTTTTTTToTyRRTTTTTTok",
  "kTTTTyoTRRTTTTTTToyTTTRRTTTToTTk",
  "kTyToTTTRRTTTTTyTTTTTTRRTToTyTTk",
  "kToTTTTTRRTTyoTTTTTTTTRRoyTTTTTk",
  "kTTTTTTTRRToTTTTTTTTTTRRTTTTTTTk",
  "kTTTTTyTRRTTTTTTTTTyoTRRTTTTTTTk",
  "kTTyTTToRRTTTTTTyToTTTRRTTTTTyTk",
  "kTTTToTTRRTTTyTToTTTTTRRTTyoTTTk",
  "kTToTTTTRRyTTToTTTTTTTRRToTTTTTk",
  "koTTTTTyRRTToTTTTTTTyTRRTTTTTTTk",
  "kTTTyTTTRRoTTTTTTyTTToRRTTTTTTyk",
  "kyTTTTTTRRTTTTyTTTToTTRRTTTyTTok",
  "kTTTTToTRRTyTTTTToTTTTRRyTTToTTk",
  "kTTToTTTRRTTTTToTTTTTyRRTToTTTTk",
  ".kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.",
];

/** Pile of fallen leaves. */
export const LEAF_PILE: Matrix = [
  "..............k.........",
  ".....k.......kRk..k.....",
  "....kyk.......k..kOk....",
  ".....kkkkkkkkkkkkkk.....",
  "....kkROyOOnORnOnOkk....",
  "...kOOyyOOOnyOnOOnOnk...",
  "..knyOOOnORyOnOnRnOOnk..",
  ".knOROnOnOnOynyRynyRROk.",
  "kOOOnRnyRyRnOOnyOROyyOOk",
  "knnRRRnynyOORyOORnyRyROk",
  "kyROnOyOOROOyyyOOyynROyk",
];

/** Three tulips in a clay pot. */
export const TULIP_POT: Matrix = [
  "......k.k......",
  ".....kpkpk.....",
  ".k.k.kpppk.....",
  "krkrkkpppk.k.k.",
  "krrrkkpppkkykyk",
  "krrrk.kGk.kyyyk",
  "krrrk.kGk.kyyyk",
  ".kGk..kGk.kyyyk",
  ".kGk..kGk..kGk.",
  ".kGGk.kGk..kGk.",
  ".kGkGkkGk.kGGk.",
  ".kGkk.kGkkGkGk.",
  ".kGkkkkGkkkkGk.",
  "kRRRRRRRRRRRRRk",
  "kRRRRRRRRRRRRRk",
  ".kOOOOOOOOOOOk.",
  ".kOOOOOOOOOOOk.",
  ".kOOOOOOOOOOOk.",
  ".kOOOOOOOOOOOk.",
  ".kOOOOOOOOOOOk.",
  ".kOOOOOOOOOOOk.",
  "..kkkkkkkkkkk..",
];

/** Cherry blossom branch for the top-left corner. */
export const BLOSSOM_BRANCH: Matrix = [
  "........kwpk..................................",
  "kk......kpypk.................kk..............",
  "uukkk....kpk.................kwpk.............",
  "uuuwpk....k..................kpypk............",
  "kkupypkk...................kk.kpk.............",
  "..kkpuuukkk..........kk...kwpkuuk.............",
  "....kkwpuuukkkkk....kwpk..kpypkk..............",
  ".....kpypuuuuuuukkkkkpypkkuupk..........kk....",
  "......kpkkuuuuuuuuuuuupuuuukkkkkkk.....kwpk...",
  ".......k..kukkwpuuuuuuuuuuuuuuuuwpkk...kpypk..",
  "...........kukpypkkkkkkkkkkuuukkpypukk..kpk...",
  "............kukpkwpk.......kkk..kpkkuukkkk....",
  ".............kukkpypk............k..kwpuuk....",
  "..............kukkpk................kpypkuk...",
  "...............kukk..................kpk.k....",
  "................k.....................k.......",
  "..............................................",
  "..............................................",
  "..............................................",
  "..............................................",
  "..............................................",
  "..............................................",
  "..............................................",
  "..............................................",
];

/** Potted blossom tree. */
export const BLOSSOM_TREE: Matrix = [
  "..............................",
  "..........kkkkkkkkkk..........",
  "........kkpppppppappkk........",
  ".......kpppppppapppppak.......",
  ".....kkppapppapawppwpppkk.....",
  "....kwppppapawppawpppppppk....",
  "....kpppapwappppppppppppak....",
  "...kpppaapapppppaapappppppk...",
  "..kapppwppppppwpppppwppapppk..",
  "..kpppppppppppppppppappppppk..",
  ".kppppapapppwpppaaapppppppppk.",
  ".kwpppppppappaapppappapappppk.",
  ".kapppapppppppppwppppwppwppak.",
  ".kappppawppppapaapppppappwppk.",
  ".kpaapppppwpppppwppppwapwpppk.",
  ".kppppwpppapppppppppppppppapk.",
  ".kpapwaapppppppppwpppwapppppk.",
  ".kppapppppappppppppppppwwpppk.",
  ".kppppppwpwpppapppwppppppppppk",
  "kwpwppwpppppppappppppppppapppk",
  "kpappppppppppaapwpppppppawpppk",
  "kpapawpppppapwappapppppppapppk",
  "kppapwppppppppwpppapaapwpappwk",
  "kpppppappppwpappppwppppppppppk",
  "kpapaapppppppapapppwppwpppppk.",
  ".kpppappapppapppppppppppwppk..",
  "..kppwppapppawppppppppapapk...",
  "...kppppappppppappappppapk....",
  "....kwpaappkkkuuukkkkkkkk.....",
  ".....kkkkkk..kuuuk............",
  "............kuuuuk............",
  ".............kuuuk............",
  ".............kuuuuk...........",
  ".............kuuuk............",
  ".............kuuuk............",
  ".............kuuuk............",
  ".............kuuuk............",
  ".............kuuuk............",
  ".............kuuuk............",
  ".......kkkkkkkuuukkkkkkk......",
  "......kmmmmmmmmmmmmmmmmmk.....",
  "......kmmmmmmmmmmmmmmmmmk.....",
  "......kmmmmmmmmmmmmmmmmmk.....",
  ".......kccccccccccccccck......",
  ".......kccccccccccccccck......",
  ".......kcmmmmmmmmmmmmmck......",
  ".......kccccccccccccccck......",
  ".......kccccccccccccccck......",
  ".......kccccccccccccccck......",
  ".......kccccccccccccccck......",
  ".......kccccccccccccccck......",
  "........kkkkkkkkkkkkkkk.......",
];

/** Tall disco speaker. */
export const SPEAKER_TALL: Matrix = [
  "kkkkkkkkkkkkkkkkkkkkkkkk",
  "kttttttttttttttttttttttk",
  "ktVVVVVVVVVVVVVVVVVVVVtk",
  "kttttttttttttttttttttttk",
  "kttttttttSSSSSSttttttttk",
  "kttttttSSSDDDDSSSttttttk",
  "kttttttSSDDDDDDSSttttttk",
  "ktttttSSDDDDDDDDSStttttk",
  "ktttttSDDDkkkkDDDStttttk",
  "ktttttSDDDkkkkDDDStttttk",
  "ktttttSDDDkkkkDDDStttttk",
  "ktttttSDDDkkkkDDDStttttk",
  "ktttttSSDDDDDDDDSStttttk",
  "kttttttSSDDDDDDSSttttttk",
  "kttttttSSSDDDDSSSttttttk",
  "kttttttttSSSSSSttttttttk",
  "kttttttttttttttttttttttk",
  "kttttttttttttttttttttttk",
  "ktttttttSSSSSSSStttttttk",
  "kttttttSSSSDDSSSSttttttk",
  "ktttttSSSDDDDDDSSStttttk",
  "kttttSSSDDDDDDDDSSSttttk",
  "kttttSSDDDDkkDDDDSSttttk",
  "kttttSSDDDkkkkDDDSSttttk",
  "kttttSDDDkkkkkkDDDSttttk",
  "kttttSDDDkkkkkkDDDSttttk",
  "kttttSSDDDkkkkDDDSSttttk",
  "kttttSSDDDDkkDDDDSSttttk",
  "kttttSSSDDDDDDDDSSSttttk",
  "ktttttSSSDDDDDDSSStttttk",
  "kttttttSSSSDDSSSSttttttk",
  "ktttttttSSSSSSSStttttttk",
  "kttttttttttttttttttttttk",
  "kttttttttttttttttttttttk",
  "kttttttttttttttttttttttk",
  "kttttttttSSSSSSttttttttk",
  "ktttttttSSDDDDSStttttttk",
  "ktttttttSDDDDDDStttttttk",
  "ktttttttSDDkkDDStttttttk",
  "ktttttttSDDkkDDStttttttk",
  "ktttttttSDDDDDDStttttttk",
  "ktttttttSSDDDDSStttttttk",
  "kttttttttSSSSSSttttttttk",
  "kttttttttttttttttttttttk",
  "kttttttttttttttttttttttk",
  "kkkkkkkkkkkkkkkkkkkkkkkk",
];

/** Small speaker. */
export const SPEAKER_SMALL: Matrix = [
  "kkkkkkkkkkkkkkkkkk",
  "kttttttttttttttttk",
  "ktVVVVVVVVVVVVVVtk",
  "ktttttSSSSSStttttk",
  "kttttSSDDDDSSttttk",
  "ktttSSDDDDDDSStttk",
  "ktttSDDDkkDDDStttk",
  "ktttSDDkkkkDDStttk",
  "ktttSDDkkkkDDStttk",
  "ktttSDDDkkDDDStttk",
  "ktttSSDDDDDDSStttk",
  "kttttSSDDDDSSttttk",
  "ktttttSSSSSStttttk",
  "kttttttttttttttttk",
  "ktttttttSStttttttk",
  "kttttttSDDSttttttk",
  "ktttttSDkkDStttttk",
  "ktttttSDkkDStttttk",
  "kttttttSDDSttttttk",
  "ktttttttSStttttttk",
  "kttttttttttttttttk",
  "kkkkkkkkkkkkkkkkkk",
];

/** Four-point sparkle. */
export const SPARKLE: Matrix = [
  "...Y...",
  "...Y...",
  "...w...",
  "YYwwYYY",
  "...Y...",
  "...Y...",
  "...Y...",
];

/** Pink roller skate. */
export const ROLLER_SKATE: Matrix = [
  "..kMMMMMMMk.......",
  "..kwwwwwwwk.......",
  "..kMMMMMMMk.......",
  "..kMMMMMMMk.......",
  "..kwwwwwwwk.......",
  "..kMMMMMMMk.......",
  "..kMMMMMMMkkkkkk..",
  "..kMMMMMMMMMMMMMk.",
  "..kMMMMMMMMMMMMMk.",
  "..kMMMMMMMMMMMMMk.",
  "..kwwwwwwwwwwwwwk.",
  "...kCCCkkkkkCCCk..",
  "..kCCCCCk.kCCCCCk.",
  "..kCCCCCk.kCCCCCk.",
  "...kCCCk...kCCCk..",
];

/** A leaf hung on the autumn garland. "O" is recoloured per leaf. */
export const GARLAND_LEAF: Matrix = ["..k..", ".kOk.", "kOOOk", ".kOk.", "..k.."];

/** A tiny pine for the winter window view. */
export const WINDOW_PINE: Matrix = ["..w..", ".wHw.", ".HHH.", "wHHHw", "HHHHH", "..u.."];
