import type { Rect, SceneLayout } from "./layout";
import { toSpeech } from "@/lib/speech";
import styles from "./Scene.module.css";

interface Props {
  rect: Rect;
  side: "plaintiff" | "defendant";
  speaker: string;
  text: string;
  anim: string;
  layout: SceneLayout;
}

export function SpeechBubble({ rect, side, speaker, text, anim, layout }: Props) {
  const { text: shown, cutOff } = toSpeech(text);
  const speakerAt = side === "plaintiff" ? layout.plaintiff : layout.defendant;
  // Tail points from the bubble toward the speaker.
  const tailX = Math.min(Math.max(speakerAt.x + 16 - rect.x, 10), rect.w - 18);
  const below = speakerAt.y > rect.y;
  return (
    <div
      className={styles.bubble}
      data-a={anim}
      data-side={side}
      style={{ left: rect.x, top: rect.y, width: rect.w, minHeight: rect.h }}
      aria-hidden="true"
    >
      <div className={styles.bubbleSpeaker}>{speaker}</div>
      {/* Keyed so React never reuses a node that SplitText has rewritten. */}
      <p key={shown} className={styles.bubbleText} data-a="bubbleText">
        {shown}
      </p>
      {cutOff && (
        <p className={styles.bubbleCut} data-a="bubbleCut">
          (The court has heard enough.)
        </p>
      )}
      <span
        className={below ? styles.tailDown : styles.tailUp}
        style={{ left: tailX }}
      />
    </div>
  );
}

/** The judge's monologue: one bubble over the bench, one line shown at a time. */
export function JudgeBubble({ layout, speaker, lines }: { layout: SceneLayout; speaker: string; lines: string[] }) {
  const rect = layout.bubbleJ;
  const tailX = Math.min(Math.max(layout.judge.x + 24 - rect.x, 10), rect.w - 18);
  const judgeBelow = layout.judge.y > rect.y;
  return (
    <div
      className={styles.bubble}
      data-a="bubbleJ"
      data-side="judge"
      style={{ left: rect.x, top: rect.y, width: rect.w, minHeight: rect.h, zIndex: 31 }}
      aria-hidden="true"
    >
      <div className={styles.bubbleSpeaker}>{speaker}</div>
      <div className={styles.monoLines}>
        {lines.map((line, i) => (
          // Keyed by content so React never reuses a node SplitText has rewritten.
          <p key={`${i}:${line}`} className={styles.bubbleText} data-a="monoLine">
            {line}
          </p>
        ))}
      </div>
      <span className={judgeBelow ? styles.tailDown : styles.tailUp} style={{ left: tailX }} />
    </div>
  );
}
