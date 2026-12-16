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
import type { JudgeId } from "@/lib/judges";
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
      </div>
    </div>
  );
}

export function JudgeFigure({ judge, at }: { judge: JudgeId; at: Pt }) {
  const s = JUDGE_SPRITES[judge];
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
        <PixelSprite matrix={WIG} px={P} y={s.wigY * P} anim="wig" className={styles.wig} />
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
