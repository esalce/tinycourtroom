import { gsap } from "./register";
import { one, type AnimEnv } from "./env";

const WEATHER_COUNT = 14;

/** Always-on ambience: clouds drift past the window, seasonal weather falls, decorations twinkle. */
export function buildAmbient(env: AnimEnv) {
  const created = buildWeather(env);
  const cleanup = () => created.forEach((el) => el.remove());
  if (env.reduced) return cleanup;
  const w = env.layout.window.w;
  env.q('[data-a="cloud"]').forEach((cloud, i) => {
    gsap.fromTo(
      cloud,
      { x: i === 0 ? 0 : -w },
      { x: w + 30, duration: 26 + i * 12, ease: "steps(90)", repeat: -1, delay: i * -9 },
    );
  });
  animateDecor(env);
  return cleanup;
}

/**
 * Seasonal weather drifting through the room: snow, petals, leaves, sun motes or
 * disco sparkles. A small fixed number of elements, recycled forever.
 */
function buildWeather(env: AnimEnv): HTMLElement[] {
  const layer = env.q('[data-a="weather"]')[0] as HTMLElement | undefined;
  if (!layer) return [];
  const { W, H } = env.layout;
  const { weather, weatherColors } = env.theme;
  const rnd = gsap.utils.random;
  const els: HTMLElement[] = [];
  const count = env.reduced ? 6 : WEATHER_COUNT;
  for (let i = 0; i < count; i++) {
    const el = document.createElement("div");
    el.className = "tc-weather";
    el.dataset.kind = weather;
    el.style.background = weatherColors[i % weatherColors.length];
    layer.appendChild(el);
    els.push(el);
    const x = rnd(0, W - 4, 1);
    const y = rnd(0, H - 4, 1);
    if (env.reduced) {
      // Still, scattered flakes: the season without the motion.
      gsap.set(el, { x, y, opacity: 0.8 });
      continue;
    }
    if (weather === "motes" || weather === "sparkles") {
      // Hang in the air and twinkle slowly (well under 3 changes a second).
      gsap.set(el, { x, y, opacity: 0 });
      gsap.to(el, {
        opacity: 1,
        duration: 0.6,
        ease: "steps(2)",
        yoyo: true,
        repeat: -1,
        repeatDelay: rnd(0.8, 2.4),
        delay: rnd(0, 3),
        repeatRefresh: true,
      });
      gsap.to(el, { y: y - rnd(6, 16), x: x + rnd(-6, 6), duration: rnd(5, 9), ease: "steps(10)", yoyo: true, repeat: -1 });
      continue;
    }
    const fall = weather === "snow" ? rnd(7, 12) : weather === "petals" ? rnd(8, 13) : rnd(6, 10);
    const drift = weather === "leaves" ? 40 : weather === "petals" ? 30 : 14;
    gsap.set(el, { x, y: -6 });
    const tl = gsap.timeline({ repeat: -1, delay: -rnd(0, fall) });
    tl.fromTo(el, { y: -6 }, { y: H + 6, duration: fall, ease: `steps(${Math.round(fall * 8)})` }, 0);
    tl.fromTo(
      el,
      { x: x - drift / 2 },
      { x: x + drift / 2, duration: fall / 3, ease: "steps(6)", yoyo: true, repeat: 2 },
      0,
    );
    if (weather !== "snow") {
      tl.fromTo(el, { rotation: 0 }, { rotation: weather === "leaves" ? 360 : 180, duration: fall, ease: "steps(8)" }, 0);
    }
  }
  return els;
}

/** Hooks the seasonal decorations expose with data-a attributes. */
function animateDecor(env: AnimEnv) {
  const { q } = env;
  const twinkle = q('[data-a="twinkle"]');
  if (twinkle.length) {
    // Lights blink in two alternating groups, about once a second.
    gsap.to(twinkle.filter((_, i) => i % 2 === 0), { opacity: 0.25, duration: 0.5, ease: "steps(1)", yoyo: true, repeat: -1, repeatDelay: 0.5 });
    gsap.to(twinkle.filter((_, i) => i % 2 === 1), { opacity: 0.25, duration: 0.5, ease: "steps(1)", yoyo: true, repeat: -1, repeatDelay: 0.5, delay: 0.5 });
  }
  const ball = q('[data-a="mirrorBall"]');
  if (ball.length) gsap.to(ball, { rotation: 8, duration: 1.2, ease: "steps(3)", yoyo: true, repeat: -1, transformOrigin: "50% 0%" });
  const spots = q('[data-a="spot"]');
  spots.forEach((spot, i) => {
    gsap.fromTo(
      spot,
      { rotation: i % 2 ? 14 : -14, opacity: 0.55 },
      { rotation: i % 2 ? -14 : 14, opacity: 0.35, duration: 2.4 + i * 0.4, ease: "steps(8)", yoyo: true, repeat: -1, transformOrigin: "50% 0%" },
    );
  });
  const sway = q('[data-a="sway"]');
  if (sway.length) gsap.to(sway, { rotation: 3, duration: 1.6, ease: "steps(4)", yoyo: true, repeat: -1, stagger: 0.4, transformOrigin: "50% 100%" });
}

/** FILING: judge blinks and nods off, jurors bob, scales tip gently. */
export function buildIdle(env: AnimEnv) {
  const { q, reduced } = env;
  const eyes = one(q, '[data-a="judgeEyes"]');
  const head = one(q, '[data-a="judgeHead"]');
  const zzz = one(q, '[data-a="zzz"]');
  let timer: gsap.core.Tween | null = null;
  let blinks = 0;

  const blink = () => {
    gsap.to(eyes, { scaleY: 0.15, duration: 0.08, ease: "steps(1)", yoyo: true, repeat: 1 });
    blinks++;
    // Every few blinks, nod off for a moment.
    if (blinks % 4 === 0 && !reduced) {
      gsap
        .timeline()
        .to(eyes, { scaleY: 0.15, duration: 0.1, ease: "steps(1)" })
        .to(head, { rotation: 7, y: 3, duration: 1.2, ease: "steps(4)" }, "<")
        .to(zzz, { opacity: 1, duration: 0.2, ease: "steps(2)" }, "<+0.5")
        .fromTo(zzz.children, { y: 0 }, { y: -4, duration: 0.5, ease: "steps(2)", stagger: 0.2, yoyo: true, repeat: 3 }, "<")
        .to(zzz, { opacity: 0, duration: 0.1, ease: "steps(1)" }, "+=0.2")
        .to(head, { rotation: 0, y: -3, duration: 0.08, ease: "steps(1)" })
        .to(eyes, { scaleY: 1.3, duration: 0.08, ease: "steps(1)" }, "<")
        .to(head, { y: 0, duration: 0.1, ease: "steps(1)" })
        .to(eyes, { scaleY: 1, duration: 0.1, ease: "steps(1)" }, "<");
    }
    timer = gsap.delayedCall(gsap.utils.random(1.6, 4.2), blink);
  };
  timer = gsap.delayedCall(1.2, blink);

  if (!reduced) {
    gsap.to(q('[data-a="juror"]'), {
      y: -1,
      duration: 0.45,
      ease: "steps(1)",
      yoyo: true,
      repeat: -1,
      stagger: { each: 0.15, from: "start" },
    });
    gsap.fromTo(q('[data-a="scalesBeam"]'), { rotation: -5 }, { rotation: 5, duration: 2.6, ease: "steps(6)", yoyo: true, repeat: -1 });
    gsap.fromTo(q('[data-a="panL"], [data-a="panR"]'), { rotation: 5 }, { rotation: -5, duration: 2.6, ease: "steps(6)", yoyo: true, repeat: -1 });
  }

  return () => {
    timer?.kill();
    const loose = [eyes, head, zzz, ...Array.from(zzz.children)];
    gsap.killTweensOf(loose);
    gsap.set(loose, { clearProps: "transform,opacity" });
  };
}

/** Focusing one side's fields: that character perks up, the other rolls its eyes. */
export function buildFocusReaction(env: AnimEnv, side: "plaintiff" | "defendant") {
  const { q, reduced } = env;
  const other = side === "plaintiff" ? "defendant" : "plaintiff";
  const body = q(`[data-a="${side}"] [data-a="body"]`);
  const eyes = q(`[data-a="${side}"] [data-a="eyes"]`);
  const otherEyes = q(`[data-a="${other}"] [data-a="eyes"]`);
  if (reduced) {
    gsap.set(eyes, { scale: 1.2 });
    return;
  }
  gsap
    .timeline()
    .to(body, { y: -6, duration: 0.1, ease: "steps(2)" })
    .to(eyes, { scale: 1.25, duration: 0.05, ease: "steps(1)" }, "<")
    .to(body, { y: 0, duration: 0.12, ease: "steps(2)" });
  gsap
    .timeline({ repeat: -1, repeatDelay: 1.4, delay: 0.3 })
    .to(otherEyes, { x: -2, y: -1, duration: 0.12, ease: "steps(1)" })
    .to(otherEyes, { x: 0, y: -2, duration: 0.12, ease: "steps(1)" })
    .to(otherEyes, { x: 2, y: -1, duration: 0.12, ease: "steps(1)" })
    .to(otherEyes, { x: 0, y: 0, duration: 0.12, ease: "steps(1)" });
}

/** ERROR: the judge has fallen asleep on the bench. */
export function buildAsleep(env: AnimEnv) {
  const { q, reduced } = env;
  const head = one(q, '[data-a="judgeHead"]');
  const zzz = one(q, '[data-a="zzz"]');
  gsap.set(q('[data-a="judgeEyes"]'), { scaleY: 0.15 });
  gsap.set(head, { rotation: 10, y: 6 });
  gsap.set(zzz, { opacity: 1 });
  gsap.set(q('[data-a="dim"]'), { opacity: 0.35 });
  if (reduced) return;
  gsap.to(head, { y: 8, duration: 1.2, ease: "steps(2)", yoyo: true, repeat: -1 });
  gsap.fromTo(zzz.children, { y: 0, opacity: 0 }, { y: -6, opacity: 1, duration: 0.9, ease: "steps(3)", stagger: 0.3, repeat: -1 });
}
