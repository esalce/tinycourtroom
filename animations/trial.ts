import { gsap, SplitText } from "./register";
import { one, typeOut, type AnimEnv } from "./env";

/*
 * The opening cutscene (IN_SESSION). One function per beat, assembled into a
 * labeled master timeline. Sprite movement uses steps() so it reads as
 * frame-based; smooth easing is saved for impacts.
 */

type Side = "plaintiff" | "defendant";

function offstageX(env: AnimEnv, side: Side) {
  const L = env.layout;
  return side === "plaintiff" ? -(L.plaintiff.x + 44) : L.W - L.defendant.x + 12;
}

export function allRise(env: AnimEnv): gsap.core.Timeline {
  const { q } = env;
  const tl = gsap.timeline();
  const fold = one(q, '[data-a="foldDialog"]');
  const banner = one(q, '[data-a="allRise"]');
  const split = SplitText.create(one(q, '[data-a="allRiseText"]'), { type: "chars" });

  tl.set(fold, { opacity: 1, scaleY: 1 })
    .call(env.sfx, ["whoosh"])
    .to(fold, { scaleY: 0, duration: 0.32, ease: "steps(4)" })
    .set(fold, { opacity: 0 })
    .to(q('[data-a="plaintiff"]'), { x: offstageX(env, "plaintiff"), duration: 0.3, ease: "steps(5)" }, 0.08)
    .to(q('[data-a="defendant"]'), { x: offstageX(env, "defendant"), duration: 0.3, ease: "steps(5)" }, 0.08)
    .to(q('[data-a="judge"], [data-a="gavel"]'), { y: 50, duration: 0.24, ease: "steps(3)" }, 0.08)
    .set(banner, { opacity: 1 }, 0.42)
    .from(
      split.chars,
      { y: -36, scale: 2.4, opacity: 0, duration: 0.16, ease: "power4.in", stagger: 0.07 },
      0.42,
    );
  split.chars.forEach((_, i) => tl.call(env.sfx, ["blip"], 0.58 + i * 0.07));
  const landed = 0.42 + 0.16 + split.chars.length * 0.07;
  tl.to(q('[data-a="world"]'), { y: 2, duration: 0.06, ease: "steps(1)", yoyo: true, repeat: 1 }, landed)
    .to(q('[data-a="juror"]'), { y: -8, duration: 0.14, ease: "steps(2)", yoyo: true, repeat: 1, stagger: 0.06 }, landed - 0.1)
    .call(env.sfx, ["allRise"], landed - 0.1)
    .to(banner, { opacity: 0, duration: 0.18, ease: "steps(2)" }, landed + 0.5);
  return tl;
}

export function judgeEnters(env: AnimEnv): gsap.core.Timeline {
  const { q } = env;
  const wig = one(q, '[data-a="wig"]');
  return gsap
    .timeline()
    .set(wig, { y: -70, opacity: 0 })
    .to(q('[data-a="judge"], [data-a="gavel"]'), { y: 0, duration: 0.5, ease: "back.out(3)" })
    .call(env.sfx, ["judgeEnters"], 0)
    .set(wig, { opacity: 1 }, 0.62)
    .to(wig, { y: 0, duration: 0.65, ease: "wigDrop" }, 0.62)
    .to(wig, { scaleY: 0.7, scaleX: 1.2, duration: 0.65, ease: "wigDrop-squash" }, 0.62)
    .call(env.sfx, ["hop"], 1.22) // wig lands after the processional
    .to({}, { duration: 0.1 });
}

function speak(env: AnimEnv, side: Side): gsap.core.Timeline {
  const { q } = env;
  const bubble = one(q, `[data-a="${side === "plaintiff" ? "bubbleP" : "bubbleD"}"]`);
  const textEl = bubble.querySelector('[data-a="bubbleText"]')!;
  const cut = bubble.querySelector('[data-a="bubbleCut"]');
  const mouth = q(`[data-a="${side}"] [data-a="mouthOpen"]`);
  const split = SplitText.create(textEl, { type: "words,chars" });
  const tl = gsap.timeline();

  tl.fromTo(bubble, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.18, ease: "steps(3)" });
  if (cut) tl.set(cut, { opacity: 0 }, 0);
  const typing = typeOut(tl, split.chars, 0.2, { maxDuration: 1.7, sfx: () => env.sfx("type") });
  const flaps = Math.max(1, Math.floor(typing / 0.1));
  tl.to(mouth, { opacity: 1, duration: 0.1, ease: "steps(1)", repeat: flaps, yoyo: true }, 0.2).set(mouth, { opacity: 0 });
  if (cut) {
    tl.to(cut, { opacity: 1, duration: 0.01 }, 0.2 + typing + 0.15).call(env.sfx, ["blip"], 0.2 + typing + 0.15);
  }
  tl.to({}, { duration: 0.65 });
  return tl;
}

export function plaintiffBeat(env: AnimEnv): gsap.core.Timeline {
  const { q, layout: L } = env;
  const p = one(q, '[data-a="plaintiff"]');
  const body = p.querySelector('[data-a="body"]');
  const tl = gsap.timeline();
  // allRise already walked the plaintiff offstage. A .set() here would record the
  // offstage position and restore it when the trial is reverted, stranding them.
  tl.to(p, { x: 8, duration: 0.42, ease: "steps(6)" })
    .call(() => dust(env, L.plaintiff.x + 16, L.plaintiffStand.y - 2, 1))
    .call(env.sfx, ["whoosh"])
    .to(body, { rotation: -10, duration: 0.08, ease: "steps(1)", yoyo: true, repeat: 1 })
    .to(p, { x: 0, duration: 0.18, ease: "steps(3)" }, "<")
    .to(q('[data-a="jurorHead"]'), { rotation: -12, x: -1, duration: 0.06, ease: "steps(1)" }, "<")
    .add(speak(env, "plaintiff"))
    // The defendant creeps back in while the plaintiff talks.
    .to(q('[data-a="defendant"]'), { x: 0, duration: 1.1, ease: "steps(8)" }, 0.9);
  return tl;
}

export function objection(env: AnimEnv): gsap.core.Timeline {
  const { q, reduced } = env;
  const d = one(q, '[data-a="defendant"]');
  const badge = one(q, '[data-a="objection"]');
  const tl = gsap
    .timeline()
    .to(q('[data-a="bubbleP"]'), { opacity: 0, duration: 0.12, ease: "steps(2)" })
    .to(d.querySelector('[data-a="body"]'), { y: -14, duration: 0.12, ease: "steps(2)", yoyo: true, repeat: 1 })
    .to(d.querySelectorAll('[data-a="armL"], [data-a="armR"]'), { rotation: 160, duration: 0.08, ease: "steps(1)" }, "<")
    .call(env.sfx, ["objection"], "<+0.1")
    .fromTo(badge, { opacity: 1, scale: 0, rotation: -18 }, { scale: 1, rotation: 0, duration: 0.32, ease: "back.out(4)" }, "<");
  if (!reduced) tl.fromTo(q('[data-a="world"]'), { x: 0 }, { x: 5, duration: 0.45, ease: "shake" }, "<+0.05");
  tl.to(badge, { opacity: 0, scale: 1.25, duration: 0.18, ease: "steps(2)" }, "+=0.35").to(
    d.querySelectorAll('[data-a="armL"], [data-a="armR"]'),
    { rotation: 0, duration: 0.08, ease: "steps(1)" },
    "<",
  );
  return tl;
}

export function defendantBeat(env: AnimEnv): gsap.core.Timeline {
  const { q } = env;
  return gsap
    .timeline()
    .to(q('[data-a="jurorHead"]'), { rotation: 12, x: 1, duration: 0.06, ease: "steps(1)", stagger: 0.02 })
    .call(env.sfx, ["blip"], 0)
    .add(speak(env, "defendant"))
    .to(q('[data-a="bubbleD"]'), { opacity: 0, duration: 0.12, ease: "steps(2)" })
    .to(q('[data-a="jurorHead"]'), { rotation: 0, x: 0, duration: 0.06, ease: "steps(1)" });
}

/** Dust puffs at a character's feet. Particles remove themselves. */
function dust(env: AnimEnv, x: number, y: number, dir: 1 | -1) {
  if (env.reduced) return;
  const puffs = env.particles.spawn(6, "tc-dust", (el, i) => {
    el.style.left = `${x - 8 + i * 3}px`;
    el.style.top = `${y}px`;
  });
  puffs.forEach((el, i) => {
    gsap.to(el, {
      physics2D: { velocity: 18 + i * 4, angle: dir > 0 ? 200 + i * 8 : -20 - i * 8, gravity: 30 },
      scale: 0.2,
      opacity: 0,
      duration: 0.6,
      ease: "steps(5)",
      onComplete: () => env.particles.remove([el]),
    });
  });
}

/** Simple fades for prefers-reduced-motion: no shake, flash or confetti. */
function reducedTrial(env: AnimEnv): gsap.core.Timeline {
  const { q } = env;
  const tl = gsap.timeline();
  const show = (sel: string, hold: number) =>
    tl
      .to(q(sel), { opacity: 1, duration: 0.3 })
      .to({}, { duration: hold })
      .to(q(sel), { opacity: 0, duration: 0.3 });
  tl.addLabel("allRise");
  show('[data-a="allRise"]', 0.8);
  tl.addLabel("judgeEnters").addLabel("plaintiff");
  show('[data-a="bubbleP"]', 2.6);
  tl.addLabel("objection");
  show('[data-a="objection"]', 0.5);
  tl.addLabel("defendant");
  show('[data-a="bubbleD"]', 2.6);
  return tl;
}

export function buildTrial(env: AnimEnv): gsap.core.Timeline {
  if (env.reduced) return reducedTrial(env);
  return gsap
    .timeline()
    .addLabel("allRise")
    .add(allRise(env))
    .addLabel("judgeEnters")
    .add(judgeEnters(env))
    .addLabel("plaintiff")
    .add(plaintiffBeat(env))
    .addLabel("objection")
    .add(objection(env))
    .addLabel("defendant")
    .add(defendantBeat(env));
}
