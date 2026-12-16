import { gsap } from "./register";
import { one, type AnimEnv } from "./env";

export const STATUS_LINES = [
  "Consulting the ancient texts...",
  "Weighing the vibes...",
  "Reviewing the snack evidence...",
  "Asking a bigger judge...",
  "Re-reading the fine print...",
  "Interviewing a nearby pigeon...",
];

export const MIN_DELIBERATION_S = 1.5;
const LOOP_S = 1.9;

interface Opts {
  /** True once the API has answered (verdict or error). */
  isReady: () => boolean;
  onDone: () => void;
}

/**
 * The deliberation loop. Repeats until the API responds and at least
 * MIN_DELIBERATION_S has passed, always finishing the current loop cleanly.
 */
export function buildDeliberation(env: AnimEnv, { isReady, onDone }: Opts) {
  const { q, reduced } = env;
  const status = q('[data-a="status"]')[0] as HTMLElement | undefined;
  const started = performance.now();
  let line = 0;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    loop.pause();
    onDone();
  };

  const nextStatus = () => {
    if (!status) return;
    const text = STATUS_LINES[line++ % STATUS_LINES.length];
    if (reduced) status.textContent = text;
    else gsap.to(status, { duration: 0.5, scrambleText: { text, chars: "#%&*!?<>/", speed: 0.8 } });
  };

  const loop = gsap.timeline({
    repeat: -1,
    onRepeat: () => {
      const elapsed = (performance.now() - started) / 1000;
      if (elapsed >= MIN_DELIBERATION_S && isReady()) finish();
    },
  });

  loop.call(nextStatus, [], 0);
  loop.call(env.sfx, ["deliberate"], 0);

  if (reduced) {
    loop.to(q('[data-a="judgeEyes"]'), { opacity: 0.3, duration: 0.4, yoyo: true, repeat: 1 }, 0.4).to({}, { duration: LOOP_S - 1.2 });
  } else {
    const gavel = one(q, '[data-a="gavel"]');
    const head = one(q, '[data-a="judgeHead"]');
    // Chin stroke: paw (with gavel) bobs while the head tilts in thought.
    loop
      .to(head, { rotation: -5, duration: 0.24, ease: "steps(2)", yoyo: true, repeat: 3 }, 0)
      .to(gavel, { x: -14, y: -8, rotation: -30, duration: 0.24, ease: "steps(2)", yoyo: true, repeat: 3 }, 0)
      .to(q('[data-a="judgeEyes"]'), { y: -2, duration: 0.2, ease: "steps(1)", yoyo: true, repeat: 1 }, 0.2);

    // Papers fly up and rain down.
    const papers = q('[data-a="paper"]');
    papers.forEach((paper, i) => {
      const angle = -125 + i * 14;
      loop
        .set(paper, { x: 0, y: 0, rotation: 0, opacity: 1 }, i * 0.06)
        .to(
          paper,
          {
            physics2D: { velocity: 120 + (i % 3) * 18, angle, gravity: 240 },
            rotation: (i % 2 ? 1 : -1) * 540,
            duration: 1.5,
            ease: "none",
          },
          i * 0.06,
        )
        .to(paper, { opacity: 0, duration: 0.15, ease: "steps(2)" }, 1.45 + i * 0.06);
    });

    // Scales swing wildly, pans counter-swing to keep hanging.
    const swing = [24, -24, 18, -12, 6, 0];
    loop
      .to(q('[data-a="scalesBeam"]'), { keyframes: { rotation: swing, ease: "sine.inOut" }, duration: LOOP_S - 0.1 }, 0)
      .to(q('[data-a="panL"], [data-a="panR"]'), { keyframes: { rotation: swing.map((r) => -r), ease: "sine.inOut" }, duration: LOOP_S - 0.1 }, 0);

    // Jurors whisper in scrambled symbols, two at a time.
    const whispers = q('[data-a="whisper"]');
    const texts = q('[data-a="whisperText"]');
    [0, 2, 4].forEach((pair, k) => {
      const at = 0.15 + k * 0.5;
      [pair, pair + 1].forEach((i, j) => {
        if (!whispers[i]) return;
        loop
          .set(whispers[i], { opacity: 1 }, at + j * 0.15)
          .to(texts[i], { duration: 0.45, scrambleText: { text: "?!#", chars: "!?#%&@*$", speed: 1 } }, at + j * 0.15)
          .set(whispers[i], { opacity: 0 }, at + j * 0.15 + 0.55);
      });
    });
    loop.to({}, { duration: 0.01 }, LOOP_S - 0.01);
  }

  return {
    timeline: loop,
    /** Skip: leave as soon as the API has answered; otherwise keep looping. */
    skip() {
      if (isReady()) finish();
    },
  };
}
