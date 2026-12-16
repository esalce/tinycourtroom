import { PixelSprite } from "./PixelSprite";
import { CHAR_PX, JUROR_OFFSETS, type Rect } from "./layout";
import { JURORS } from "@/sprites/characters";
import { JUROR_BEANIE, JUROR_CROWN, JUROR_SANTA, JUROR_SHADES, SEASON_COLORS, SHADES_COLORS } from "@/sprites/seasonal";
import type { ThemeId } from "@/lib/themes";
import { PALETTE } from "@/sprites/palette";
import { useTheme } from "./ThemeContext";
import styles from "./Scene.module.css";

const SHIRTS = [PALETTE.gold, PALETTE.pink, PALETTE.mint, PALETTE.red, PALETTE.cream, PALETTE.woodLight];

export function JuryBox({ box }: { box: Rect }) {
  const { room, id: themeId } = useTheme();
  const seats = [
    ...JUROR_OFFSETS.back.map((dx) => ({ x: box.x + dx, y: box.y - 30 })),
    ...JUROR_OFFSETS.front.map((dx) => ({ x: box.x + dx, y: box.y - 16 })),
  ];
  return (
    <>
      {/* back tier rail */}
      <svg
        className={styles.abs}
        style={{ left: box.x + 2, top: box.y - 14, width: box.w - 4, height: 6 }}
        viewBox={`0 0 ${box.w - 4} 6`}
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <rect x={0} y={0} width={box.w - 4} height={6} fill={PALETTE.ink} />
        <rect x={1} y={1} width={box.w - 6} height={2} fill={room.woodLight} />
        <rect x={1} y={3} width={box.w - 6} height={2} fill={room.wood} />
      </svg>
      {seats.map((seat, i) => {
        const juror = JURORS[i];
        return (
          <div
            key={juror.name}
            className={styles.juror}
            data-a="juror"
            data-side={seat.x + 10 < box.x + box.w / 2 ? "l" : "r"}
            style={{ left: seat.x, top: seat.y, zIndex: i < 3 ? 1 : 3 }}
          >
            <div className={styles.jurorBody} style={{ background: SHIRTS[i] }} />
            <div
              className={styles.jurorHead}
              data-a="jurorHead"
              style={{ position: "absolute", left: 0, top: 0, width: juror.matrix[0].length * CHAR_PX, height: juror.matrix.length * CHAR_PX }}
            >
              <PixelSprite matrix={juror.matrix} px={CHAR_PX} />
              <JurorAccessory theme={themeId} juror={juror.name} />
            </div>
            <div className={styles.whisper} data-a="whisper">
              <span data-a="whisperText">···</span>
            </div>
          </div>
        );
      })}
      {/* front panel */}
      <svg
        className={styles.abs}
        style={{ left: box.x, top: box.y, width: box.w, height: box.h, zIndex: 4 }}
        viewBox={`0 0 ${box.w} ${box.h}`}
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <WoodPanel w={box.w} h={box.h} />
      </svg>
    </>
  );
}

/** Where each juror's head starts (top row) and where its eyes are, in sprite pixels. */
const JUROR_HEADS: Record<string, { top: number; eyes: number }> = {
  bunny: { top: 3, eyes: 5 },
  duck: { top: 0, eyes: 3 },
  mouse: { top: 2, eyes: 4 },
  bear: { top: 1, eyes: 3 },
  pig: { top: 1, eyes: 3 },
  chick: { top: 0, eyes: 3 },
};

/** Seasonal hat or glasses for a juror, inside the head wrapper so it tilts with whispers. */
function JurorAccessory({ theme, juror }: { theme: ThemeId; juror: string }) {
  const head = JUROR_HEADS[juror] ?? { top: 0, eyes: 3 };
  const P = CHAR_PX;
  switch (theme) {
    case "winter":
      return <PixelSprite matrix={JUROR_SANTA} px={P} colors={SEASON_COLORS} y={(head.top - 5) * P} data-acc="hat" />;
    case "spring":
      return <PixelSprite matrix={JUROR_CROWN} px={P} colors={SEASON_COLORS} y={(head.top - 1) * P} data-acc="hat" />;
    case "autumn":
      return <PixelSprite matrix={JUROR_BEANIE} px={P} colors={SEASON_COLORS} y={(head.top - 5) * P} data-acc="hat" />;
    case "summer":
    case "disco":
      return <PixelSprite matrix={JUROR_SHADES} px={P} colors={SHADES_COLORS[theme]} y={(head.eyes - 1) * P} data-acc="shades" />;
    default:
      return null;
  }
}

/** A wood panel with stepped corners, a highlight ledge and inset panels. */
export function WoodPanel({ w, h, insets = true }: { w: number; h: number; insets?: boolean }) {
  const room = useTheme().room;
  const panels = Math.max(1, Math.round(w / 34));
  const pw = (w - 8 - (panels - 1) * 4) / panels;
  return (
    <g>
      <rect x={1} y={0} width={w - 2} height={h} fill={PALETTE.ink} />
      <rect x={0} y={1} width={w} height={h - 1} fill={PALETTE.ink} />
      <rect x={1} y={1} width={w - 2} height={h - 2} fill={room.wood} />
      <rect x={1} y={1} width={w - 2} height={4} fill={room.woodLight} />
      <rect x={1} y={5} width={w - 2} height={1} fill={PALETTE.ink} />
      <rect x={1} y={h - 4} width={w - 2} height={3} fill={room.woodDark} />
      {insets &&
        Array.from({ length: panels }).map((_, i) => (
          <g key={i}>
            <rect x={4 + i * (pw + 4)} y={9} width={pw} height={h - 16} fill={room.woodDark} />
            <rect x={5 + i * (pw + 4)} y={10} width={pw - 1} height={h - 17} fill={room.wood} />
          </g>
        ))}
    </g>
  );
}
