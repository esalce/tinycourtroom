import { PixelSprite } from "./PixelSprite";
import { CHAR_PX, JUDGE_SIZE, LITIGANT_SIZE, type Pt } from "./layout";
import {
  GAVEL,
  JUDGE_SPRITES,
  LITIGANT_ARM,
  LITIGANT_ARM_Y,
  LITIGANT_BODY,
  LITIGANT_BOW,
  LITIGANT_COWLICK,
  LITIGANT_EYES,
  LITIGANT_EYES_Y,
  LITIGANT_MOUTH_CLOSED,
  LITIGANT_MOUTH_OPEN,
  LITIGANT_MOUTH_Y,
  PAW,
  WIG,
} from "@/sprites/characters";
import { PALETTE } from "@/sprites/palette";
import {
  JUDGE_BEANIE,
  JUDGE_CROWN,
  JUDGE_SANTA,
  JUDGE_SHADES,
  JUDGE_SHADES_FROG,
  LIT_AFRO,
  LIT_BEANIE,
  LIT_CROWN,
  LIT_SANTA,
  LIT_SCARF,
  LIT_SHADES,
  SEASON_COLORS,
  SHADES_COLORS,
  SPARKLE,
} from "@/sprites/seasonal";
import type { JudgeId } from "@/lib/judges";
import type { ThemeId } from "@/lib/themes";
import { useTheme } from "./ThemeContext";
import styles from "./Scene.module.css";


const P = CHAR_PX;

export function Litigant({ side, at }: { side: "plaintiff" | "defendant"; at: Pt }) {
  const colors =
    side === "plaintiff"
      ? { h: PALETTE.plum, q: PALETTE.pink }
      : { h: PALETTE.woodDark, q: PALETTE.mint };
  return (
    <div
      className={styles.litigant}
      data-a={side}
      style={{ left: at.x, top: at.y, width: LITIGANT_SIZE.w, height: LITIGANT_SIZE.h }}
    >
      <div className={styles.litigantInner} data-a="body">
        <PixelSprite matrix={LITIGANT_ARM} px={P} colors={colors} x={-1 * P} y={LITIGANT_ARM_Y * P} anim="armL" className={styles.armL} />
        <PixelSprite matrix={LITIGANT_ARM} px={P} colors={colors} x={14 * P} y={LITIGANT_ARM_Y * P} anim="armR" className={styles.armR} />
        <PixelSprite matrix={LITIGANT_BODY} px={P} colors={colors} />
        {side === "plaintiff" ? (
          <PixelSprite matrix={LITIGANT_BOW} px={P} x={10 * P} y={0} />
        ) : (
          <PixelSprite matrix={LITIGANT_COWLICK} px={P} colors={colors} x={8 * P} y={-2 * P} />
        )}
        <PixelSprite matrix={LITIGANT_EYES} px={P} y={LITIGANT_EYES_Y * P} anim="eyes" className={styles.eyes} />
        <PixelSprite matrix={LITIGANT_MOUTH_CLOSED} px={P} y={LITIGANT_MOUTH_Y * P} anim="mouth" />
        <PixelSprite matrix={LITIGANT_MOUTH_OPEN} px={P} y={LITIGANT_MOUTH_Y * P} anim="mouthOpen" className={styles.hidden} />
        <LitigantAccessory side={side} colors={colors} />
      </div>
    </div>
  );
}

/** Seasonal hat, glasses or hairdo, layered over the litigant (moves with hops). */
function LitigantAccessory({ side, colors }: { side: "plaintiff" | "defendant"; colors: Record<string, string> }) {
  const theme = useTheme().id;
  const c = { ...SEASON_COLORS, ...colors };
  switch (theme) {
    case "winter":
      return <PixelSprite matrix={LIT_SANTA} px={P} colors={c} y={-6 * P} data-acc="hat" />;
    case "spring":
      return <PixelSprite matrix={LIT_CROWN} px={P} colors={c} y={-2 * P} data-acc="hat" />;
    case "autumn":
      return (
        <>
          <PixelSprite matrix={LIT_SCARF} px={P} colors={c} y={11 * P} data-acc="scarf" />
          <PixelSprite matrix={LIT_BEANIE} px={P} colors={c} y={-5 * P} data-acc="hat" />
        </>
      );
    case "summer":
      return <PixelSprite matrix={LIT_SHADES} px={P} colors={SHADES_COLORS.summer} y={(LITIGANT_EYES_Y - 1) * P} data-acc="shades" />;
    case "disco":
      return (
        <>
          <PixelSprite matrix={LIT_AFRO} px={P} colors={c} x={-4 * P} y={-8 * P} data-acc="hair" />
          {side === "plaintiff" && <PixelSprite matrix={LITIGANT_BOW} px={P} x={14 * P} y={-5 * P} />}
          <PixelSprite matrix={LIT_SHADES} px={P} colors={SHADES_COLORS.disco} y={(LITIGANT_EYES_Y - 1) * P} data-acc="shades" />
        </>
      );
    default:
      return null;
  }
}

/** Seasonal hat for the judge, drawn relative to the wig so it drops in with it. */
function JudgeHat({ theme }: { theme: ThemeId }) {
  switch (theme) {
    case "winter":
      return <PixelSprite matrix={JUDGE_SANTA} px={P} colors={SEASON_COLORS} y={-7 * P} data-acc="hat" />;
    case "spring":
      return <PixelSprite matrix={JUDGE_CROWN} px={P} colors={SEASON_COLORS} y={-1 * P} data-acc="hat" />;
    case "autumn":
      return <PixelSprite matrix={JUDGE_BEANIE} px={P} colors={SEASON_COLORS} y={-7 * P} data-acc="hat" />;
    default:
      return null;
  }
}

export function JudgeFigure({ judge, at }: { judge: JudgeId; at: Pt }) {
  const s = JUDGE_SPRITES[judge];
  const theme = useTheme().id;
  const shades = SHADES_COLORS[theme];
  return (
    <div
      className={styles.judge}
      data-a="judge"
      style={{ left: at.x, top: at.y, width: JUDGE_SIZE.w, height: JUDGE_SIZE.h }}
    >
      <div className={styles.judgeHead} data-a="judgeHead">
        <PixelSprite matrix={s.body} px={P} />
        <PixelSprite matrix={s.eyes} px={P} y={s.eyesY * P} anim="judgeEyes" className={styles.eyes} />
        <PixelSprite matrix={s.mouth} px={P} y={s.mouthY * P} anim="judgeMouth" />
        <PixelSprite matrix={s.mouthOpen} px={P} y={s.mouthY * P} anim="judgeMouthOpen" className={styles.hidden} />
        <div
          className={styles.wig}
          data-a="wig"
          style={{ position: "absolute", left: 0, top: s.wigY * P, width: WIG[0].length * P, height: WIG.length * P }}
        >
          <PixelSprite matrix={WIG} px={P} />
          <JudgeHat theme={theme} />
        </div>
        {shades && (
          <PixelSprite
            matrix={judge === "ribbit" ? JUDGE_SHADES_FROG : JUDGE_SHADES}
            px={P}
            colors={shades}
            y={(s.eyesY - 1) * P}
            data-acc="shades"
          />
        )}
        {theme === "disco" && (
          <PixelSprite matrix={SPARKLE} px={1} colors={SEASON_COLORS} x={judge === "ribbit" ? 44 : 40} y={judge === "ribbit" ? -2 : 8} anim="twinkle" />
        )}
      </div>
      <div className={styles.zzz} data-a="zzz" aria-hidden="true">
        <span>z</span>
        <span>z</span>
        <span>Z</span>
      </div>
    </div>
  );
}

export function Gavel({ judge, at }: { judge: JudgeId; at: Pt }) {
  const paw = JUDGE_SPRITES[judge].paw;
  return (
    <div className={styles.gavel} data-a="gavel" style={{ left: at.x, top: at.y, width: 11 * P, height: 12 * P }}>
      <PixelSprite matrix={GAVEL} px={P} />
      <PixelSprite matrix={PAW(paw)} px={P} x={3 * P} y={8 * P} />
    </div>
  );
}
