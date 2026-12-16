import type { ReactNode } from "react";
import type { Rect, SceneLayout } from "./layout";
import { useTheme } from "./ThemeContext";
import { CODES, PALETTE, type Matrix } from "@/sprites/palette";
import * as S from "@/sprites/seasonal";
import type { ThemeId } from "@/lib/themes";
import styles from "./ThemeDecor.module.css";

/*
 * Seasonal decorations. "back" sits on the wall and floor behind the furniture
 * and people (window view, garland, wall ornaments, a big corner prop, disco
 * floor and spotlights); "front" holds small floor props in front of the
 * stands. Everything is drawn as 1px-row rects in one SVG per layer.
 *
 * Animation hooks (no animation here): data-a="twinkle" (lights, floor tiles,
 * sparkles), "mirrorBall", "spot" (with data-ox/data-oy pivot), "sway".
 */

const INK = PALETTE.ink;
const SC = S.SEASON_COLORS;

type Colors = Record<string, string>;

/** Draws a pixel matrix as merged row rects. */
function Mx({ m, x, y, px = 1, colors, flip }: { m: Matrix; x: number; y: number; px?: number; colors?: Colors; flip?: boolean }) {
  const pal: Colors = colors ? { ...SC, ...colors } : SC;
  const w = m[0]?.length ?? 0;
  const out: ReactNode[] = [];
  m.forEach((row, ry) => {
    let i = 0;
    while (i < row.length) {
      const code = row[i];
      let n = 1;
      while (i + n < row.length && row[i + n] === code) n++;
      if (code !== ".") {
        const rx = flip ? w - i - n : i;
        out.push(<rect key={`${ry}-${i}`} x={x + rx * px} y={y + ry * px} width={n * px} height={px} fill={pal[code] ?? CODES[code]} />);
      }
      i += n;
    }
  });
  return <>{out}</>;
}

/** Plain rect list: [x, y, w, h, fill]. */
type R = [number, number, number, number, string];
function Rects({ rs }: { rs: R[] }) {
  return (
    <>
      {rs.map(([x, y, w, h, fill], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />
      ))}
    </>
  );
}

const mh = (m: Matrix) => m.length;
const mw = (m: Matrix) => m[0]?.length ?? 0;

/* --------------------------------- layout --------------------------------- */

interface Spots {
  land: boolean;
  /** Centre x of the left pillar (matches the Backdrop pillars). */
  pillarX: number;
  /** Big standing prop to the right of the defendant: left x, floor y. */
  corner: { x: number; base: number };
  /** Floor prop anchors in front of everything: left x, floor y, max width. */
  floor: { x: number; base: number; w: number }[];
}

function spotsFor(L: SceneLayout): Spots {
  const land = L.orientation === "landscape";
  return land
    ? {
        land,
        pillarX: 77,
        corner: { x: L.W - 32, base: L.defendantStand.y - 7 },
        floor: [
          { x: 1, base: L.H - 1, w: L.plaintiffStand.x - 2 },
          { x: L.defendantStand.x + L.defendantStand.w + 1, base: L.H - 1, w: L.W - (L.defendantStand.x + L.defendantStand.w) - 2 },
        ],
      }
    : {
        land,
        pillarX: 17,
        corner: { x: L.W - 34, base: L.floorY + 7 },
        floor: [
          {
            x: L.plaintiffStand.x + L.plaintiffStand.w + 1,
            base: L.H - 1,
            w: L.defendantStand.x - (L.plaintiffStand.x + L.plaintiffStand.w) - 2,
          },
        ],
      };
}

/* ------------------------------ wall garlands ------------------------------ */

function sagY(x: number, period: number, sag: number, y0: number) {
  const t = (((x % period) + period) % period) / period;
  return y0 + Math.round(sag * Math.sin(Math.PI * t));
}

function Wire({ W, period, sag, y0, color = INK }: { W: number; period: number; sag: number; y0: number; color?: string }) {
  const rs: R[] = [];
  for (let x = 0; x < W; x++) {
    const a = sagY(x, period, sag, y0);
    const b = sagY(x + 1, period, sag, y0);
    rs.push([x, Math.min(a, b), 1, Math.max(1, Math.abs(b - a)), color]);
  }
  return <Rects rs={rs} />;
}

function hangPoints(W: number, period: number, fracs: number[]) {
  const pts: number[] = [];
  for (let a = 0; a * period < W; a++) for (const f of fracs) pts.push(a * period + Math.round(f * period));
  return pts.filter((x) => x > 1 && x < W - 2);
}

const LIGHT_COLORS = [PALETTE.red, PALETTE.gold, SC.B, SC.G, PALETTE.pink];

/** Holiday string lights along the crown moulding. Every bulb blinks. */
function StringLights({ W, sag }: { W: number; sag: number }) {
  const period = 24;
  const y0 = 4;
  return (
    <g data-part="lights">
      <Wire W={W} period={period} sag={sag} y0={y0} color={SC.H} />
      {hangPoints(W, period, [0.3, 0.7]).map((x, i) => {
        const y = sagY(x, period, sag, y0);
        const c = LIGHT_COLORS[i % LIGHT_COLORS.length];
        return (
          <g key={x}>
            <rect x={x} y={y + 1} width={2} height={1} fill={INK} />
            <g data-a="twinkle" data-i={i}>
              <rect x={x - 1} y={y + 2} width={4} height={3} fill={INK} />
              <rect x={x} y={y + 5} width={2} height={1} fill={INK} />
              <rect x={x} y={y + 2} width={2} height={3} fill={c} />
              <rect x={x} y={y + 2} width={1} height={1} fill={PALETTE.white} />
            </g>
          </g>
        );
      })}
    </g>
  );
}

/** Triangle pennants on a string. */
function Bunting({ W, colors, sag, period = 30 }: { W: number; colors: string[]; sag: number; period?: number }) {
  const y0 = 4;
  const rs: R[] = [];
  hangPoints(W, period, [0.17, 0.5, 0.83]).forEach((cx, i) => {
    const y = sagY(cx, period, sag, y0) + 1;
    const c = colors[i % colors.length];
    for (let r = 0; r < 7; r++) {
      const half = Math.max(0, 3 - Math.floor(r / 2));
      rs.push([cx - half - 1, y + r, half * 2 + 3, 1, INK]);
      if (r < 6) rs.push([cx - half, y + r, half * 2 + 1, 1, c]);
    }
  });
  return (
    <g data-part="bunting">
      <Rects rs={rs} />
      <Wire W={W} period={period} sag={sag} y0={y0} />
    </g>
  );
}

const LEAF_COLORS = [SC.O, SC.R, PALETTE.gold];

function LeafGarland({ W, sag }: { W: number; sag: number }) {
  const period = 26;
  const y0 = 4;
  return (
    <g data-part="leaves">
      <Wire W={W} period={period} sag={sag} y0={y0} color={PALETTE.woodDark} />
      {hangPoints(W, period, [0.2, 0.5, 0.8]).map((x, i) => (
        <Mx key={x} m={S.GARLAND_LEAF} x={x - 2} y={sagY(x, period, sag, y0) - 1 + (i % 2)} colors={{ O: LEAF_COLORS[i % 3] }} />
      ))}
    </g>
  );
}

/* ------------------------------- window view ------------------------------- */

/** Scenery inside the window panes, clipped to the glass, with the mullions redrawn on top. */
function WindowScene({ r, theme }: { r: Rect; theme: ThemeId }) {
  const ox = r.x + 3;
  const oy = r.y + 3;
  const iw = r.w - 6;
  const ih = r.h - 6;
  const rs: R[] = [];
  const put = (x: number, y: number, w: number, h: number, fill: string) => {
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(iw, x + w);
    const y1 = Math.min(ih, y + h);
    if (x1 > x0 && y1 > y0) rs.push([ox + x0, oy + y0, x1 - x0, y1 - y0, fill]);
  };
  const hillTop = (x: number, cx: number, peak: number, half: number, depth: number) => {
    const d = (x + 0.5 - cx) / half;
    return Math.abs(d) >= 1 ? ih : peak + Math.round(d * d * depth);
  };
  const hill = (cx: number, peak: number, half: number, depth: number, fill: string) => {
    for (let x = 0; x < iw; x++) {
      const top = hillTop(x, cx, peak, half, depth);
      if (top < ih) put(x, top, 1, ih - top, fill);
    }
  };
  const disc = (cx: number, cy: number, rad: number, fill: string, cut?: (x: number, y: number) => boolean) => {
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++)
      for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= rad * rad && !cut?.(x, y)) put(x, y, 1, 1, fill);
      }
  };
  const mx: { m: Matrix; x: number; y: number; colors?: Colors }[] = [];
  const f = (a: number) => Math.round(a * iw);
  const g = (a: number) => Math.round(a * ih);

  switch (theme) {
    case "winter": {
      for (const [a, b] of [[0.45, 0.1], [0.62, 0.24], [0.88, 0.08], [0.33, 0.3], [0.76, 0.36], [0.95, 0.3], [0.08, 0.5]])
        put(f(a), g(b), 1, 1, PALETTE.white);
      const mx0 = f(0.17);
      const my0 = g(0.25);
      disc(mx0, my0, 4.2, PALETTE.cream, (x, y) => (x + 0.5 - (mx0 + 2)) ** 2 + (y + 0.5 - (my0 - 1.5)) ** 2 < 3.4 ** 2);
      const back = { cx: f(0.78), peak: g(0.5), half: iw * 0.62, depth: ih * 0.55 };
      hill(back.cx, back.peak, back.half, back.depth, SC.I);
      const front = { cx: f(0.18), peak: g(0.66), half: iw * 0.6, depth: ih * 0.45 };
      hill(front.cx, front.peak, front.half, front.depth, PALETTE.white);
      for (const a of [0.66, 0.86]) {
        const x = f(a);
        mx.push({ m: S.WINDOW_PINE, x: x - 2, y: hillTop(x, back.cx, back.peak, back.half, back.depth) - 5 });
      }
      // cabin with a lit window
      const cx = f(0.2);
      const cy = hillTop(cx, front.cx, front.peak, front.half, front.depth);
      put(cx - 3, cy - 4, 7, 4, PALETTE.woodDark);
      put(cx - 4, cy - 6, 9, 2, PALETTE.red);
      put(cx - 3, cy - 7, 7, 1, PALETTE.white);
      put(cx - 1, cy - 3, 2, 2, PALETTE.gold);
      break;
    }
    case "spring": {
      hill(f(0.8), g(0.5), iw * 0.6, ih * 0.5, "#7FC86A");
      hill(f(0.15), g(0.7), iw * 0.65, ih * 0.4, "#4FA04A");
      for (const [a, b] of [[0.3, 0.72], [0.62, 0.55]]) {
        const x = f(a);
        const y = g(b);
        put(x, y - 3, 1, 6, PALETTE.woodDark);
        disc(x + 0.5, y - 5, 3.6, PALETTE.pink);
        put(x - 1, y - 7, 1, 1, PALETTE.white);
        put(x + 2, y - 5, 1, 1, PALETTE.white);
        put(x - 2, y - 4, 1, 1, PALETTE.blush);
      }
      for (let i = 0; i < 9; i++) put(f(0.05 + i * 0.11), g(0.84 + (i % 3) * 0.05), 1, 1, i % 2 ? PALETTE.gold : PALETTE.white);
      break;
    }
    case "summer": {
      disc(f(0.78), g(0.26), 5.2, PALETTE.gold);
      disc(f(0.78) - 1, g(0.26) - 1, 2.4, SC.Y);
      const sea = g(0.56);
      put(0, sea, iw, g(0.82) - sea, SC.Q);
      put(0, sea, iw, 1, "#1F9FB8");
      for (let x = 2; x < iw; x += 7) put(x + ((x / 7) % 2 ? 2 : 0), sea + 3 + ((x / 7) % 2), 3, 1, PALETTE.white);
      put(0, g(0.82), iw, ih - g(0.82), SC.T);
      for (let x = 3; x < iw; x += 9) put(x, g(0.9), 1, 1, PALETTE.woodLight);
      // sailboat
      const bx = f(0.28);
      put(bx - 3, sea - 1, 7, 2, PALETTE.red);
      put(bx, sea - 7, 1, 6, INK);
      for (let i = 0; i < 4; i++) put(bx + 1, sea - 6 + i, i + 1, 1, PALETTE.white);
      break;
    }
    case "autumn": {
      disc(f(0.2), g(0.38), 4.5, "#FFE08A");
      const back = { cx: f(0.75), peak: g(0.52), half: iw * 0.65, depth: ih * 0.5 };
      hill(back.cx, back.peak, back.half, back.depth, "#C8702B");
      const front = { cx: f(0.15), peak: g(0.72), half: iw * 0.65, depth: ih * 0.4 };
      hill(front.cx, front.peak, front.half, front.depth, "#8A9E3B");
      const trees: [number, string][] = [[0.42, SC.O], [0.64, SC.R], [0.86, PALETTE.gold], [0.12, SC.O]];
      trees.forEach(([a, c], i) => {
        const x = f(a);
        const base = i === 3 ? hillTop(x, front.cx, front.peak, front.half, front.depth) : hillTop(x, back.cx, back.peak, back.half, back.depth);
        put(x, base - 4, 1, 4, PALETTE.woodDark);
        disc(x + 0.5, base - 6, 3.3, c);
        put(x - 1, base - 8, 1, 1, PALETTE.gold);
      });
      break;
    }
    case "disco": {
      const starCols = [PALETTE.white, SC.Y, SC.C, PALETTE.white];
      for (const [i, [a, b]] of ([[0.1, 0.1], [0.35, 0.22], [0.55, 0.08], [0.82, 0.18], [0.68, 0.32], [0.22, 0.4], [0.92, 0.42]] as const).entries())
        put(f(a), g(b), 1, 1, starCols[i % starCols.length]);
      const mx0 = f(0.8);
      const my0 = g(0.22);
      disc(mx0, my0, 3.8, SC.M, (x, y) => (x + 0.5 - (mx0 - 2)) ** 2 + (y + 0.5 - (my0 - 1)) ** 2 < 3.2 ** 2);
      const blds: [number, number, number][] = [[0, 0.16, 0.42], [0.15, 0.14, 0.62], [0.3, 0.2, 0.36], [0.5, 0.12, 0.5], [0.62, 0.18, 0.7], [0.8, 0.2, 0.46]];
      const lit = [SC.M, SC.C, SC.Y];
      blds.forEach(([a, w, h], bi) => {
        const x = f(a);
        const bw = Math.max(5, f(w));
        const top = ih - g(h);
        put(x, top, bw, ih - top, "#3A2466");
        put(x, top, bw, 1, "#55308A");
        for (let wy = top + 3; wy < ih - 1; wy += 3)
          for (let wx = x + 1; wx < x + bw - 1; wx += 2) if ((wx * 7 + wy * 3 + bi) % 4 === 0) put(wx, wy, 1, 1, lit[(wx + wy + bi) % 3]);
      });
      break;
    }
  }

  const vx = r.x + Math.floor(r.w / 2) - 1;
  const hy = r.y + Math.floor(r.h / 2) - 1;
  return (
    <g data-part="windowView">
      <Rects rs={rs} />
      {mx.map((p, i) => (
        <ClipMx key={i} {...p} clip={{ x: ox, y: oy, w: iw, h: ih }} ox={ox} oy={oy} />
      ))}
      <rect x={vx} y={r.y + 3} width={2} height={r.h - 6} fill={INK} />
      <rect x={r.x + 3} y={hy} width={r.w - 6} height={2} fill={INK} />
      {theme === "winter" && <SillSnow r={r} />}
    </g>
  );
}

/** A matrix placed in window-local coordinates, clipped to the glass. */
function ClipMx({ m, x, y, colors, clip, ox, oy }: { m: Matrix; x: number; y: number; colors?: Colors; clip: Rect; ox: number; oy: number }) {
  const pal: Colors = colors ? { ...SC, ...colors } : SC;
  const rs: R[] = [];
  m.forEach((row, ry) => {
    [...row].forEach((code, rx) => {
      if (code === ".") return;
      const ax = ox + x + rx;
      const ay = oy + y + ry;
      if (ax >= clip.x && ax < clip.x + clip.w && ay >= clip.y && ay < clip.y + clip.h) rs.push([ax, ay, 1, 1, pal[code] ?? CODES[code]]);
    });
  });
  return <Rects rs={rs} />;
}

/** Snow piled on the window sill. */
function SillSnow({ r }: { r: Rect }) {
  const y = r.y + r.h - 3;
  const rs: R[] = [[r.x - 2, y, r.w + 4, 2, PALETTE.white]];
  for (let x = r.x - 1; x < r.x + r.w + 1; x += 5) rs.push([x, y - 1, 3, 1, PALETTE.white]);
  rs.push([r.x - 2, y + 1, r.w + 4, 1, SC.I]);
  return <Rects rs={rs} />;
}

/* ------------------------------- disco bits -------------------------------- */

/** A stepped light cone from (x0, y0) to (x1, y1). */
function Cone({ x0, y0, x1, y1, top, bottom, fill }: { x0: number; y0: number; x1: number; y1: number; top: number; bottom: number; fill: string }) {
  const rs: R[] = [];
  for (let y = y0; y < y1; y += 2) {
    const t = (y - y0) / (y1 - y0);
    const cx = x0 + (x1 - x0) * t;
    const half = (top + (bottom - top) * t) / 2;
    rs.push([Math.round(cx - half), y, Math.round(half * 2), 2, fill]);
  }
  return (
    <g data-a="spot" data-ox={x0} data-oy={y0}>
      {/* inner opacity so the beam stays faint even when the outer group is animated */}
      <g opacity={0.35}>
        <Rects rs={rs} />
      </g>
    </g>
  );
}

function DanceFloor({ L }: { L: SceneLayout }) {
  const cols = [SC.M, SC.C, SC.Y, SC.V];
  const rug = {
    x0: L.bench.x + 10,
    x1: L.bench.x + L.bench.w - 10,
    y0: L.bench.y + L.bench.h - 2,
    y1: L.bench.y + L.bench.h - 2 + (L.orientation === "landscape" ? 46 : 30),
  };
  const tiles: ReactNode[] = [];
  const j0 = Math.ceil((L.floorY + 2) / 8);
  let n = 0;
  for (let j = j0; j * 8 < L.H; j++) {
    for (let i = -1; i * 16 < L.W; i++) {
      if ((i + j) % 2 !== 0) continue;
      const x = i * 16 + 8;
      const y = j * 8 + 1;
      if (x + 15 > rug.x0 && x < rug.x1 && y + 7 > rug.y0 && y < rug.y1) continue;
      tiles.push(
        <rect key={`${i}-${j}`} data-a="twinkle" data-i={n} x={x} y={y} width={15} height={7} fill={cols[(i + j * 3 + 8) % 4]} opacity={0.75} />,
      );
      n++;
    }
  }
  return <g data-part="danceFloor">{tiles}</g>;
}

function MirrorBall({ cx, len }: { cx: number; len: number }) {
  const m = S.MIRROR_BALL;
  return (
    <g data-part="mirrorBallRig">
      <rect x={cx} y={3} width={1} height={len} fill={PALETTE.greyDark} />
      <g data-a="mirrorBall">
        <Mx m={m} x={cx - Math.floor(mw(m) / 2)} y={3 + len} />
      </g>
    </g>
  );
}

function Speck({ x, y, c, i }: { x: number; y: number; c: string; i: number }) {
  return (
    <g data-a="twinkle" data-i={i}>
      <rect x={x - 1} y={y} width={3} height={1} fill={c} />
      <rect x={x} y={y - 1} width={1} height={3} fill={c} />
    </g>
  );
}

/* --------------------------------- layers ---------------------------------- */

function BackDecor({ L, theme }: { L: SceneLayout; theme: ThemeId }) {
  const sp = spotsFor(L);
  const { corner } = sp;
  const sag = sp.land ? 5 : 3;
  const at = (m: Matrix, cx: number, base: number) => ({ x: Math.round(cx - mw(m) / 2), y: base - mh(m) });

  switch (theme) {
    case "winter": {
      const tree = S.XMAS_TREE;
      const tx = corner.x + 1;
      const ty = corner.base - mh(tree);
      const w = at(S.WREATH, sp.pillarX, 14 + mh(S.WREATH));
      return (
        <>
          <WindowScene r={L.window} theme={theme} />
          <Mx m={S.WREATH} {...w} />
          <Mx m={tree} x={tx} y={ty} />
          <g data-a="twinkle" data-i={0}>
            <Mx m={S.XMAS_LIGHTS_A} x={tx} y={ty} />
          </g>
          <g data-a="twinkle" data-i={1}>
            <Mx m={S.XMAS_LIGHTS_B} x={tx} y={ty} />
          </g>
          <Mx m={S.PRESENT_SMALL} x={tx - 9} y={corner.base - mh(S.PRESENT_SMALL) + 2} colors={{ P: SC.G, L: SC.H, Q: PALETTE.gold }} />
          <Mx m={S.PRESENT_SMALL} x={tx + 17} y={corner.base - mh(S.PRESENT_SMALL) + 3} colors={{ P: SC.B, L: "#4A9ED0", Q: PALETTE.white }} />
          <StringLights W={L.W} sag={sag} />
        </>
      );
    }
    case "spring": {
      const bt = S.BLOSSOM_TREE;
      const tulips = S.TULIP_POT;
      return (
        <>
          <WindowScene r={L.window} theme={theme} />
          <Mx m={bt} x={corner.x + 1} y={corner.base - mh(bt)} />
          <Mx m={tulips} x={L.bench.x + 3} y={L.bench.y - mh(tulips) + 1} />
          <Bunting W={L.W} sag={sag} period={36} colors={[PALETTE.pink, PALETTE.gold, PALETTE.mint, PALETTE.cream, SC.V]} />
          <g data-a="sway" data-ox={0} data-oy={14}>
            <Mx m={S.BLOSSOM_BRANCH} x={0} y={14} />
          </g>
        </>
      );
    }
    case "summer": {
      const pot = S.PALM_POT;
      const px = corner.x;
      const py = corner.base - mh(pot);
      return (
        <>
          <WindowScene r={L.window} theme={theme} />
          <Mx m={S.LIFE_RING} {...at(S.LIFE_RING, sp.pillarX, 16 + mh(S.LIFE_RING))} />
          <Mx m={pot} x={px} y={py} />
          <g data-a="sway" data-ox={px + 16} data-oy={py + 16}>
            <Mx m={S.PALM_FRONDS} x={px - 4} y={py + 8} />
          </g>
          <Bunting W={L.W} sag={sag} period={44} colors={[SC.O, PALETTE.gold, SC.Q, PALETTE.white, PALETTE.red]} />
        </>
      );
    }
    case "autumn": {
      const bale = S.HAY_BALE;
      const bx = corner.x;
      const by = corner.base - mh(bale);
      return (
        <>
          <WindowScene r={L.window} theme={theme} />
          <Mx m={S.WREATH} {...at(S.WREATH, sp.pillarX, 14 + mh(S.WREATH))} colors={{ G: SC.O, H: SC.R, r: PALETTE.gold }} />
          <Mx m={bale} x={bx} y={by} />
          <Mx m={S.PUMPKIN} x={bx + 2} y={by - mh(S.PUMPKIN) + 2} />
          <Mx m={S.PUMPKIN_SMALL} x={bx + 18} y={by - mh(S.PUMPKIN_SMALL) + 1} />
          <LeafGarland W={L.W} sag={sag} />
        </>
      );
    }
    case "disco": {
      const spk = S.SPEAKER_TALL;
      const ballX = sp.land ? L.flags[1].x - 14 : 42;
      const specks: [number, number][] = sp.land
        ? [[24, 30], [56, 14], [92, 46], [126, 22], [226, 70], [306, 92], [186, 36], [40, 52]]
        : [[8, 30], [60, 22], [30, 128], [150, 132], [112, 66], [170, 150], [6, 150]];
      const specCols = [SC.C, SC.M, SC.Y, PALETTE.white];
      const cones = [
        { fx: L.plaintiff.x + 8, tx: L.plaintiff.x + 16, ty: L.plaintiffStand.y + 6, c: SC.C },
        { fx: L.defendant.x + 24, tx: L.defendant.x + 16, ty: L.defendantStand.y + 6, c: SC.M },
      ];
      return (
        <>
          <WindowScene r={L.window} theme={theme} />
          <DanceFloor L={L} />
          <Mx m={spk} x={corner.x + 4} y={corner.base - mh(spk) + 2} />
          {specks.map(([x, y], i) => (
            <Speck key={i} x={x} y={y} c={specCols[i % 4]} i={i} />
          ))}
          {cones.map((c, i) => (
            <Cone key={i} x0={c.fx} y0={7} x1={c.tx} y1={c.ty} top={4} bottom={sp.land ? 42 : 34} fill={c.c} />
          ))}
          {cones.map((c, i) => (
            <g key={`f${i}`}>
              <rect x={c.fx - 4} y={3} width={8} height={4} fill={INK} />
              <rect x={c.fx - 3} y={6} width={6} height={1} fill={c.c} />
            </g>
          ))}
          <MirrorBall cx={ballX} len={sp.land ? 10 : 8} />
        </>
      );
    }
  }
}

function FrontDecor({ L, theme }: { L: SceneLayout; theme: ThemeId }) {
  const sp = spotsFor(L);
  const [a, b] = sp.floor;
  /** Place up to two props in a floor slot, bottom-aligned, side by side and centred. */
  const slot = (s: { x: number; base: number; w: number }, items: { m: Matrix; colors?: Colors; dy?: number }[]) => {
    const total = items.reduce((n, it) => n + mw(it.m), 0) + (items.length - 1);
    let x = Math.round(s.x + (s.w - total) / 2);
    return items.map((it, i) => {
      const node = <Mx key={i} m={it.m} x={x} y={s.base - mh(it.m) + (it.dy ?? 0)} colors={it.colors} />;
      x += mw(it.m) + 1;
      return node;
    });
  };
  const red = { P: PALETTE.red, L: "#B02A40", Q: PALETTE.gold };
  const green = { P: SC.G, L: SC.H, Q: PALETTE.white };

  switch (theme) {
    case "winter": {
      const st = S.STOCKING;
      const sy = L.bench.y + 6;
      return (
        <>
          <Mx m={st} x={L.bench.x + 4} y={sy} px={2} />
          <Mx m={st} x={L.bench.x + L.bench.w - 4 - mw(st) * 2} y={sy} px={2} flip colors={{ r: SC.G, G: PALETTE.red }} />
          {sp.land ? (
            <>
              {slot(a, [{ m: S.SNOWMAN }])}
              {slot(b, [{ m: S.PRESENT_BIG, colors: red }])}
            </>
          ) : (
            slot(a, [{ m: S.SNOWMAN }, { m: S.PRESENT_SMALL, colors: green }])
          )}
        </>
      );
    }
    case "spring":
      return sp.land ? (
        <>
          {slot(a, [{ m: S.TULIP_POT }])}
          {slot(b, [{ m: S.TULIP_POT, colors: { r: SC.V, p: PALETTE.white, y: PALETTE.pink } }])}
        </>
      ) : (
        <>{slot(a, [{ m: S.TULIP_POT }, { m: S.TULIP_POT, colors: { r: SC.V, p: PALETTE.white, y: PALETTE.pink } }])}</>
      );
    case "summer":
      return sp.land ? (
        <>
          {slot(a, [{ m: S.BEACH_BALL }])}
          {slot(b, [{ m: S.BUCKET }])}
        </>
      ) : (
        <>{slot(a, [{ m: S.BEACH_BALL }, { m: S.BUCKET }])}</>
      );
    case "autumn":
      return sp.land ? (
        <>
          {slot(a, [{ m: S.PUMPKIN }])}
          {slot(b, [{ m: S.PUMPKIN_SMALL }])}
          <Mx m={S.LEAF_PILE} x={L.plaintiffStand.x + L.plaintiffStand.w + 2} y={L.H - mh(S.LEAF_PILE)} />
        </>
      ) : (
        <>{slot(a, [{ m: S.PUMPKIN }, { m: S.PUMPKIN_SMALL }])}</>
      );
    case "disco":
      return sp.land ? (
        <>
          {slot(a, [{ m: S.ROLLER_SKATE }])}
          {slot(b, [{ m: S.SPEAKER_SMALL }])}
        </>
      ) : (
        <>{slot(a, [{ m: S.SPEAKER_SMALL }, { m: S.ROLLER_SKATE }])}</>
      );
  }
}

/**
 * Seasonal decorations. "back" sits on the wall behind the furniture;
 * "front" sits on the floor in front of the stands.
 */
export function ThemeDecor({ layout: L, layer }: { layout: SceneLayout; layer: "back" | "front" }) {
  const theme = useTheme();
  return (
    <svg
      className={`${styles.layer} ${layer === "front" ? styles.front : ""}`}
      data-decor={layer}
      data-theme={theme.id}
      width={L.W}
      height={L.H}
      viewBox={`0 0 ${L.W} ${L.H}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {layer === "back" ? <BackDecor L={L} theme={theme.id} /> : <FrontDecor L={L} theme={theme.id} />}
    </svg>
  );
}
