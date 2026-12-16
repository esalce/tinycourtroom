import { PixelSprite } from "./PixelSprite";
import { Gavel, JudgeFigure, Litigant } from "./Character";
import { JuryBox, WoodPanel } from "./JuryBox";
import { JudgeBubble, SpeechBubble } from "./SpeechBubble";
import type { SceneLayout } from "./layout";
import { CLOUD, PAPER, PUDDLE } from "@/sprites/characters";
import { PALETTE } from "@/sprites/palette";
import { getJudge, type JudgeId } from "@/lib/judges";
import { ThemeDecor } from "./ThemeDecor";
import { useTheme } from "./ThemeContext";
import styles from "./Scene.module.css";

interface SceneProps {
  layout: SceneLayout;
  judge: JudgeId;
  plaintiffName: string;
  defendantName: string;
  plaintiffSpeech: string;
  defendantSpeech: string;
}

export function Scene({ layout: L, judge, plaintiffName, defendantName, plaintiffSpeech, defendantSpeech }: SceneProps) {
  const j = getJudge(judge);
  const room = useTheme().room;
  return (
    <div className={styles.world} data-a="world">
      <Backdrop L={L} />
      <WindowView L={L} />
      <ThemeDecor layout={L} layer="back" />
      <Flag at={L.flags[0]} cloth={room.flagA} />
      <Flag at={L.flags[1]} cloth={room.flagB} />
      <Scales at={L.scales} />

      <JudgeFigure judge={judge} at={L.judge} />
      <Gavel judge={judge} at={L.gavel} />
      <svg
        className={styles.abs}
        data-a="bench"
        style={{ left: L.bench.x, top: L.bench.y, width: L.bench.w, height: L.bench.h, zIndex: 5 }}
        viewBox={`0 0 ${L.bench.w} ${L.bench.h}`}
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <WoodPanel w={L.bench.w} h={L.bench.h} />
      </svg>
      <div
        className={styles.nameplate}
        data-a="nameplate"
        style={{ left: L.nameplate.x, top: L.nameplate.y, width: L.nameplate.w, height: L.nameplate.h }}
      >
        {j.name.toUpperCase()}
      </div>

      <JuryBox box={L.jury} />

      <Litigant side="plaintiff" at={L.plaintiff} />
      <Litigant side="defendant" at={L.defendant} />
      <Stand rect={L.plaintiffStand} name={plaintiffName} side="plaintiff" />
      <Stand rect={L.defendantStand} name={defendantName} side="defendant" />

      <PixelSprite
        matrix={PUDDLE("p")}
        px={2}
        anim="puddleP"
        className={styles.puddle}
        x={L.plaintiffStand.x + L.plaintiffStand.w / 2 - 16}
        y={L.plaintiffStand.y - 8}
      />
      <PixelSprite
        matrix={PUDDLE("m")}
        px={2}
        anim="puddleD"
        className={styles.puddle}
        x={L.defendantStand.x + L.defendantStand.w / 2 - 16}
        y={L.defendantStand.y - 8}
      />

      <ThemeDecor layout={L} layer="front" />

      {/* ---------- effects ---------- */}
      <div className={styles.weather} data-a="weather" />
      <div className={styles.dim} data-a="dim" />
      <div className={styles.papers} style={{ left: L.judge.x + 20, top: L.judge.y + 20 }}>
        {Array.from({ length: 6 }).map((_, i) => (
          <PixelSprite key={i} matrix={PAPER} px={2} anim="paper" className={styles.paper} />
        ))}
      </div>

      <SpeechBubble rect={L.bubbleP} side="plaintiff" speaker={plaintiffName} text={plaintiffSpeech} anim="bubbleP" layout={L} />
      <SpeechBubble rect={L.bubbleD} side="defendant" speaker={defendantName} text={defendantSpeech} anim="bubbleD" layout={L} />
    </div>
  );
}

/** Overlay effects that must sit above the shaking world (dim, flash, banners). */
export function SceneFx({ layout: L, judgeName, monologue }: { layout: SceneLayout; judgeName: string; monologue: string[] }) {
  return (
    <>
      <JudgeBubble layout={L} speaker={judgeName} lines={monologue} />
      <div
        className={styles.foldDialog}
        data-a="foldDialog"
        style={{ left: L.dialog.x, top: L.dialog.y, width: L.dialog.w, height: L.dialog.h }}
      />
      <div className={styles.flash} data-a="flash" />
      <div className={styles.ring} data-a="ring" />
      <div className={styles.fx} data-a="fx" />
      <div
        className={styles.banner}
        data-a="allRise"
        style={{ left: L.banner.x, top: L.banner.y, width: L.banner.w, height: L.banner.h }}
        aria-hidden="true"
      >
        <span data-a="allRiseText">ALL RISE</span>
      </div>
      <div
        className={styles.objection}
        data-a="objection"
        style={{ left: L.W / 2 - 60, top: L.H / 2 - 40, width: 120, height: 80 }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 60 40" width="120" height="80" shapeRendering="crispEdges">
          <Starburst />
        </svg>
        <span>OBJECTION!</span>
      </div>
      <div
        className={styles.reveal}
        data-a="reveal"
        style={{ left: L.reveal.x, top: L.reveal.y, width: L.reveal.w, minHeight: L.reveal.h }}
        aria-hidden="true"
      >
        <div className={styles.revealLabel} data-a="revealLabel" />
        <div className={styles.revealName} data-a="revealName" />
        <div className={styles.revealHeadline} data-a="revealHeadline" />
      </div>
    </>
  );
}

function Starburst() {
  // A chunky, original 12-point burst drawn on a 60x40 grid.
  const pts: string[] = [];
  const spikes = 12;
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? 1 : 0.62;
    pts.push(`${Math.round(30 + Math.cos(a) * 29 * r)},${Math.round(20 + Math.sin(a) * 19 * r)}`);
  }
  const inner = pts
    .map((p) => p.split(",").map(Number))
    .map(([x, y]) => `${Math.round(30 + (x - 30) * 0.82)},${Math.round(20 + (y - 20) * 0.78)}`);
  return (
    <>
      <polygon points={pts.join(" ")} fill={PALETTE.ink} transform="translate(2 2)" />
      <polygon points={pts.join(" ")} fill={PALETTE.ink} />
      <polygon points={inner.join(" ")} fill={PALETTE.red} />
    </>
  );
}

function Backdrop({ L }: { L: SceneLayout }) {
  const room = useTheme().room;
  const pillars = L.orientation === "landscape" ? [70, 236] : [10, 156];
  return (
    <svg
      className={styles.abs}
      style={{ left: 0, top: 0, width: L.W, height: L.H }}
      viewBox={`0 0 ${L.W} ${L.H}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <defs>
        <pattern id="dither" width="2" height="2" patternUnits="userSpaceOnUse">
          <rect width="2" height="2" fill={room.wall} />
          <rect width="1" height="1" fill={room.wallDark} />
          <rect x="1" y="1" width="1" height="1" fill={room.wallDark} />
        </pattern>
        <pattern id="floor" width="16" height="8" patternUnits="userSpaceOnUse">
          <rect width="16" height="8" fill={room.woodDark} />
          <rect width="16" height="1" fill={PALETTE.ink} />
          <rect x="7" y="0" width="1" height="8" fill={PALETTE.ink} opacity="0.35" />
          <rect x="1" y="2" width="5" height="1" fill={room.wood} />
        </pattern>
        <pattern id="floorDither" width="2" height="2" patternUnits="userSpaceOnUse">
          <rect width="1" height="1" fill={PALETTE.ink} />
          <rect x="1" y="1" width="1" height="1" fill={PALETTE.ink} />
        </pattern>
      </defs>
      <rect width={L.W} height={L.floorY} fill={room.wall} />
      {/* wainscot band, dithered */}
      <rect y={L.floorY - 26} width={L.W} height={26} fill="url(#dither)" />
      <rect y={L.floorY - 27} width={L.W} height={1} fill={PALETTE.ink} />
      {/* pillars */}
      {pillars.map((x) => (
        <g key={x}>
          <rect x={x} y={0} width={14} height={L.floorY} fill={room.wallDark} />
          <rect x={x + 2} y={0} width={2} height={L.floorY} fill={room.wall} />
          <rect x={x - 2} y={L.floorY - 6} width={18} height={6} fill={PALETTE.ink} />
        </g>
      ))}
      {/* crown moulding */}
      <rect y={0} width={L.W} height={3} fill={PALETTE.ink} />
      <rect y={3} width={L.W} height={1} fill={room.woodLight} />
      {/* floor */}
      <rect y={L.floorY} width={L.W} height={L.H - L.floorY} fill="url(#floor)" />
      <rect y={L.floorY} width={L.W} height={4} fill="url(#floorDither)" />
      <rect y={L.floorY} width={L.W} height={1} fill={PALETTE.ink} />
      {/* rug under the bench */}
      <rect
        x={L.bench.x + 10}
        y={L.bench.y + L.bench.h - 2}
        width={L.bench.w - 20}
        height={L.orientation === "landscape" ? 46 : 30}
        fill={room.rug}
      />
      <rect
        x={L.bench.x + 13}
        y={L.bench.y + L.bench.h + 1}
        width={L.bench.w - 26}
        height={L.orientation === "landscape" ? 40 : 24}
        fill="none"
        stroke={room.rugTrim}
        strokeWidth="1"
      />
    </svg>
  );
}

function WindowView({ L }: { L: SceneLayout }) {
  const r = L.window;
  const room = useTheme().room;
  return (
    <div className={styles.window} style={{ left: r.x, top: r.y, width: r.w, height: r.h }} aria-hidden="true">
      <div className={styles.sky} data-a="sky" style={{ background: room.sky }}>
        <PixelSprite matrix={CLOUD} px={1} anim="cloud" x={4} y={6} />
        <PixelSprite matrix={CLOUD} px={2} anim="cloud" x={r.w - 10} y={18} />
      </div>
      <svg
        className={styles.abs}
        style={{ left: 0, top: 0, width: r.w, height: r.h }}
        viewBox={`0 0 ${r.w} ${r.h}`}
        shapeRendering="crispEdges"
      >
        <rect x={0} y={0} width={r.w} height={3} fill={PALETTE.ink} />
        <rect x={0} y={r.h - 3} width={r.w} height={3} fill={PALETTE.ink} />
        <rect x={0} y={0} width={3} height={r.h} fill={PALETTE.ink} />
        <rect x={r.w - 3} y={0} width={3} height={r.h} fill={PALETTE.ink} />
        <rect x={1} y={1} width={r.w - 2} height={1} fill={room.woodLight} />
        <rect x={Math.floor(r.w / 2) - 1} y={0} width={2} height={r.h} fill={PALETTE.ink} />
        <rect x={0} y={Math.floor(r.h / 2) - 1} width={r.w} height={2} fill={PALETTE.ink} />
        <rect x={-2} y={r.h - 2} width={r.w + 4} height={3} fill={room.woodLight} />
      </svg>
    </div>
  );
}

function Flag({ at, cloth }: { at: { x: number; y: number }; cloth: string }) {
  return (
    <svg
      className={styles.abs}
      style={{ left: at.x, top: at.y, width: 16, height: 62 }}
      viewBox="0 0 16 62"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x={1} y={0} width={4} height={4} fill={PALETTE.gold} />
      <rect x={2} y={4} width={2} height={56} fill={PALETTE.ink} />
      <rect x={0} y={58} width={6} height={4} fill={PALETTE.ink} />
      <g data-a="flagCloth">
        <rect x={4} y={5} width={12} height={16} fill={PALETTE.ink} />
        <rect x={4} y={6} width={11} height={14} fill={cloth} />
        <rect x={8} y={10} width={4} height={4} fill={PALETTE.gold} />
        <rect x={9} y={9} width={2} height={1} fill={PALETTE.gold} />
      </g>
    </svg>
  );
}

function Scales({ at }: { at: { x: number; y: number } }) {
  return (
    <div className={styles.scales} style={{ left: at.x, top: at.y }} aria-hidden="true">
      <svg className={styles.abs} style={{ left: 0, top: 0, width: 24, height: 26 }} viewBox="0 0 24 26" shapeRendering="crispEdges">
        <rect x={11} y={2} width={2} height={20} fill={PALETTE.ink} />
        <rect x={7} y={22} width={10} height={2} fill={PALETTE.ink} />
        <rect x={5} y={24} width={14} height={2} fill={PALETTE.gold} />
        <rect x={10} y={0} width={4} height={3} fill={PALETTE.gold} />
      </svg>
      <div className={styles.scalesBeam} data-a="scalesBeam">
        <svg width="24" height="3" viewBox="0 0 24 3" shapeRendering="crispEdges" style={{ display: "block" }}>
          <rect x={0} y={0} width={24} height={3} fill={PALETTE.ink} />
          <rect x={1} y={1} width={22} height={1} fill={PALETTE.gold} />
        </svg>
        <Pan side="L" />
        <Pan side="R" />
      </div>
    </div>
  );
}

function Pan({ side }: { side: "L" | "R" }) {
  return (
    <div className={side === "L" ? styles.panL : styles.panR} data-a={`pan${side}`}>
      <svg width="8" height="10" viewBox="0 0 8 10" shapeRendering="crispEdges" style={{ display: "block" }}>
        <rect x={3} y={0} width={1} height={7} fill={PALETTE.ink} />
        <rect x={0} y={6} width={8} height={2} fill={PALETTE.ink} />
        <rect x={1} y={6} width={6} height={1} fill={PALETTE.gold} />
        <rect x={1} y={8} width={6} height={2} fill={PALETTE.ink} />
      </svg>
    </div>
  );
}

function Stand({ rect, name, side }: { rect: { x: number; y: number; w: number; h: number }; name: string; side: string }) {
  return (
    <div className={styles.stand} data-a={side === "plaintiff" ? "standP" : "standD"} style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>
      <svg className={styles.abs} style={{ left: 0, top: 0, width: rect.w, height: rect.h }} viewBox={`0 0 ${rect.w} ${rect.h}`} shapeRendering="crispEdges" aria-hidden="true">
        <WoodPanel w={rect.w} h={rect.h} insets={false} />
      </svg>
      <div className={styles.standTag} data-side={side}>
        <span className={styles.standRole}>{side === "plaintiff" ? "PLAINTIFF" : "DEFENDANT"}</span>
        <span className={styles.standName}>{name || "—"}</span>
      </div>
    </div>
  );
}
