import { gsap, SplitText } from "./register";
import { one, typeOut, type AnimEnv } from "./env";
import type { Verdict } from "@/lib/schema";


interface VerdictOpts {
  verdict: Verdict;
  plaintiffName: string;
  defendantName: string;
  focusHeading: () => void;
  onComplete: () => void;
}

/** The announcement names the guilty party; the headline below carries the ruling. */
export function revealName(v: Verdict, p: string, d: string) {
  if (v.winner === "plaintiff") return { label: "THE COURT FINDS", name: `${d.toUpperCase()}: GUILTY` };
  if (v.winner === "defendant") return { label: "THE COURT FINDS", name: `${p.toUpperCase()}: GUILTY` };
  return { label: "THE COURT FINDS", name: "BOTH GUILTY" };
}

/**
 * The judge explains the ruling from the bench, line by line, before anyone
 * learns who is guilty. The judge is lifted above the hush so they stay lit.
 */
export function monologue(env: AnimEnv) {
  const { q, reduced } = env;
  const bubble = one(q, '[data-a="bubbleJ"]');
  const lines = q('[data-a="monoLine"]');
  const mouth = q('[data-a="judgeMouthOpen"]');
  const tl = gsap.timeline();
  if (!lines.length) return tl;
  tl.set(q('[data-a="judge"]'), { zIndex: 27 })
    .set(q('[data-a="bench"]'), { zIndex: 28 })
    .set(q('[data-a="nameplate"]'), { zIndex: 29 })
    .set(q('[data-a="gavel"]'), { zIndex: 30 })
    .set(lines, { opacity: 0 });
  if (reduced) tl.to(bubble, { opacity: 1, duration: 0.3 });
  else
    tl.fromTo(bubble, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.18, ease: "steps(3)", transformOrigin: "50% 100%" })
      .call(env.sfx, ["blip"], "<");

  lines.forEach((line, i) => {
    const at = tl.duration();
    if (i > 0) tl.set(lines[i - 1], { opacity: 0 }, at);
    tl.set(line, { opacity: 1 }, at);
    if (reduced) {
      const words = (line.textContent ?? "").split(/\s+/).length;
      tl.fromTo(line, { opacity: 0 }, { opacity: 1, duration: 0.3 }, at).to({}, { duration: Math.min(Math.max(words * 0.35, 2), 4.5) });
      return;
    }
    const split = SplitText.create(line, { type: "words,chars" });
    const sub = gsap.timeline();
    const typing = typeOut(sub, split.chars, 0.05, { maxDuration: 2.2, sfx: () => env.sfx("type") });
    const flaps = Math.max(1, Math.floor(typing / 0.12));
    sub.to(mouth, { opacity: 1, duration: 0.12, ease: "steps(1)", repeat: flaps, yoyo: true }, 0.05).set(mouth, { opacity: 0 });
    // A small nod on the last word of each line, then a beat to let it land.
    sub.to(q('[data-a="judgeHead"]'), { y: 2, duration: 0.08, ease: "steps(1)", yoyo: true, repeat: 1 }, 0.05 + typing);
    // Hold long enough to actually read the line: about 3 words a second.
    const words = (line.textContent ?? "").split(/\s+/).length;
    sub.to({}, { duration: Math.min(Math.max(words * 0.3, 1.2), 4) });
    tl.add(sub, at);
  });

  tl.to(bubble, { opacity: 0, duration: 0.15, ease: "steps(2)" });
  // The judge stays lifted into the gavel beat, which restores the stacking.
  return tl;
}

export function hush(env: AnimEnv) {
  return gsap
    .timeline()
    .to(env.q('[data-a="dim"]'), { opacity: 0.55, duration: 0.15, ease: "steps(3)" })
    .to({}, { duration: 0.6 }); // everything freezes
}

export function gavel(env: AnimEnv) {
  const { q, layout: L } = env;
  const g = one(q, '[data-a="gavel"]');
  const tl = gsap
    .timeline()
    .set(q('[data-a="judge"]'), { zIndex: 27 })
    .set(q('[data-a="bench"]'), { zIndex: 28 })
    .set(q('[data-a="nameplate"]'), { zIndex: 29 })
    .set(q('[data-a="gavel"]'), { zIndex: 30 })
    .to(g, { rotation: -45, duration: 0.45, ease: "power2.out" })
    .to(g, { rotation: -88, duration: 0.3, ease: "power1.inOut" }) // too far
    .to(g, { rotation: -80, duration: 0.12, ease: "steps(2)" })
    .to(g, { rotation: 88, duration: 0.09, ease: "power4.in" }) // slam
    .call(env.sfx, ["gavel"]);
  // 3-frame white flash, once.
  tl.set(q('[data-a="flash"]'), { opacity: 0.9 }).set(q('[data-a="flash"]'), { opacity: 0 }, "+=0.05");
  const hitX = L.gavel.x + 34;
  const hitY = L.gavel.y + 20;
  tl.fromTo(q('[data-a="world"]'), { x: 0 }, { x: 6, duration: 0.5, ease: "shake" }, "<-0.05")
    .fromTo(
      q('[data-a="ring"]'),
      { x: hitX - 20, y: hitY - 20, scale: 0.2, opacity: 1 },
      { scale: 6, opacity: 0, duration: 0.55, ease: "power2.out", immediateRender: false },
      "<",
    )
    .to(g, { rotation: 0, duration: 0.24, ease: "steps(3)" }, "+=0.1")
    // Back under the dim so the reveal reads cleanly.
    .set(q('[data-a="judge"], [data-a="bench"], [data-a="nameplate"], [data-a="gavel"]'), { zIndex: "" });
  return tl;
}

export function reveal(env: AnimEnv, o: VerdictOpts) {
  const { q } = env;
  const { label, name } = revealName(o.verdict, o.plaintiffName, o.defendantName);
  const nameEl = one(q, '[data-a="revealName"]');
  const tl = gsap
    .timeline()
    .set(one(q, '[data-a="revealLabel"]'), { textContent: label })
    .set(one(q, '[data-a="revealHeadline"]'), { textContent: o.verdict.headline, opacity: 0 })
    .set(nameEl, { textContent: "" })
    .set(q('[data-a="reveal"]'), { opacity: 1 });
  if (env.reduced) {
    tl.set(nameEl, { textContent: name }).fromTo(q('[data-a="reveal"]'), { opacity: 0 }, { opacity: 1, duration: 0.4 });
  } else {
    const t0 = tl.duration();
    tl.to(nameEl, {
      duration: 1.1,
      scrambleText: { text: name, chars: "ABCDEFGHIJKLMNOPQRSTUVWXYZ#!?", revealDelay: 0.35, speed: 0.7 },
    });
    for (let i = 0; i < 8; i++) tl.call(env.sfx, ["type"], t0 + i * 0.12);
  }
  tl.to(q('[data-a="revealHeadline"]'), { opacity: 1, duration: 0.3, ease: "steps(3)" }).to({}, { duration: 0.5 });
  return tl;
}

export function react(env: AnimEnv, o: VerdictOpts) {
  const { q, layout: L, reduced } = env;
  const tl = gsap.timeline();
  const winners = o.verdict.winner === "both_guilty" ? [] : [o.verdict.winner];
  const losers =
    o.verdict.winner === "both_guilty"
      ? (["plaintiff", "defendant"] as const)
      : ([o.verdict.winner === "plaintiff" ? "defendant" : "plaintiff"] as const);

  tl.to(q('[data-a="dim"]'), { opacity: 0.25, duration: 0.2, ease: "steps(2)" })
    .set(q('[data-a="plaintiff"], [data-a="defendant"], [data-a="standP"], [data-a="standD"], [data-a="puddleP"], [data-a="puddleD"]'), { zIndex: 28 });

  winners.forEach((side) => {
    const body = q(`[data-a="${side}"] [data-a="body"]`);
    tl.call(env.sfx, ["verdictWin"], 0.1);
    if (reduced) return;
    tl.fromTo(body, { y: -26 }, { y: 0, duration: 0.8, ease: "winnerBounce", repeat: 1, immediateRender: false }, 0.1)
      .fromTo(body, { scaleY: 1, scaleX: 1 }, { scaleY: 0.8, scaleX: 1.15, duration: 0.8, ease: "winnerBounce-squash", repeat: 1, immediateRender: false }, 0.1)
      .to(q(`[data-a="${side}"] [data-a="armL"]`), { rotation: 150, duration: 0.1, ease: "steps(1)" }, 0.1)
      .to(q(`[data-a="${side}"] [data-a="armR"]`), { rotation: -150, duration: 0.1, ease: "steps(1)" }, 0.1)
      .call(() => confetti(env, side === "plaintiff" ? L.plaintiff.x + 16 : L.defendant.x + 16, side === "plaintiff" ? L.plaintiff.y : L.defendant.y), [], 0.15);
  });

  // One sound for the losing side(s): a deflate once the winner's jingle ends, or the both-guilty sting.
  tl.call(env.sfx, [winners.length ? "deflate" : "verdictBoth"], winners.length ? 1.5 : 0.1);
  losers.forEach((side) => {
    const body = q(`[data-a="${side}"] [data-a="body"]`);
    const puddle = q(`[data-a="${side === "plaintiff" ? "puddleP" : "puddleD"}"]`);
    if (reduced) {
      tl.to(body, { opacity: 0, duration: 0.6 }, 0.3).to(puddle, { opacity: 1, duration: 0.6 }, 0.3);
      return;
    }
    tl.to(q(`[data-a="${side}"] [data-a="eyes"]`), { scaleY: 0.3, y: 2, duration: 0.1, ease: "steps(1)" }, 0.3)
      .to(body, { scaleY: 0.12, scaleX: 1.35, y: 10, duration: 1.8, ease: "steps(9)" }, 0.5)
      .fromTo(puddle, { opacity: 0, scaleX: 0.2 }, { opacity: 1, scaleX: 1, duration: 0.9, ease: "steps(5)", immediateRender: false }, 1.4)
      .to(body, { opacity: 0, duration: 0.2, ease: "steps(2)" }, 2.2);
  });
  tl.to({}, { duration: 0.2 });
  return tl;
}

export function documentBeat(env: AnimEnv, o: VerdictOpts) {
  const { q } = env;
  const layer = one(q, '[data-a="docLayer"]');
  const doc = one(q, '[data-a="doc"]');
  const tl = gsap
    .timeline()
    .to(q('[data-a="reveal"]'), { opacity: 0, duration: 0.2, ease: "steps(2)" })
    .to(q('[data-a="dim"]'), { opacity: 0.7, duration: 0.2, ease: "steps(2)" }, "<")
    .set(layer, { autoAlpha: 1 });
  if (env.reduced) tl.fromTo(doc, { opacity: 0 }, { opacity: 1, duration: 0.5 });
  else
    tl.fromTo(doc, { scaleY: 0.04, opacity: 1 }, { scaleY: 1, duration: 0.75, ease: "back.out(1.2)" }).call(env.sfx, ["whoosh"], "<");
  tl.call(o.focusHeading);
  return tl;
}

export function stamp(env: AnimEnv) {
  const { q, reduced } = env;
  const seal = one(q, '[data-a="seal"]');
  const so = one(q, '[data-a="stamp"]');
  const path = one(q, '[data-a="signature"]') as SVGPathElement;
  const len = Math.ceil(path.getTotalLength?.() ?? 400);
  const tl = gsap.timeline();
  if (reduced) {
    return tl
      .fromTo(seal, { opacity: 0 }, { opacity: 1, duration: 0.3 })
      .fromTo(so, { opacity: 0 }, { opacity: 0.88, duration: 0.3 })
      .fromTo(path, { opacity: 0 }, { opacity: 1, duration: 0.3 });
  }
  tl.set(path, { strokeDasharray: len, strokeDashoffset: len })
    .fromTo(seal, { y: -260, scale: 2.4, rotation: -30, opacity: 0 }, { y: 0, scale: 1, rotation: 0, opacity: 1, duration: 0.45, ease: "power3.in" })
    .call(env.sfx, ["stamp"])
    .fromTo(q('[data-a="doc"]'), { y: 0 }, { y: 7, duration: 0.4, ease: "jolt" })
    .fromTo(so, { scale: 3, opacity: 0, rotation: -24 }, { scale: 1, opacity: 0.88, rotation: -9, duration: 0.2, ease: "power4.in" }, "-=0.1")
    .call(env.sfx, ["stamp"])
    .to(path, { strokeDashoffset: 0, duration: 1.2, ease: "power1.inOut" }, "+=0.1");
  return tl;
}

export function buildVerdict(env: AnimEnv, o: VerdictOpts): gsap.core.Timeline {
  const tl = gsap.timeline({ onComplete: o.onComplete });
  tl.addLabel("hush").add(hush(env));
  tl.addLabel("monologue").add(monologue(env));
  if (!env.reduced) tl.addLabel("gavel").add(gavel(env));
  else
    tl.addLabel("gavel")
      .call(env.sfx, ["gavel"])
      .set(env.q('[data-a="judge"], [data-a="bench"], [data-a="nameplate"], [data-a="gavel"]'), { zIndex: "" });
  tl.addLabel("reveal")
    .add(reveal(env, o))
    .addLabel("react")
    .add(react(env, o))
    .addLabel("document")
    .add(documentBeat(env, o))
    .addLabel("stamp")
    .add(stamp(env));
  return tl;
}

/** Out of jurisdiction: no gavel, confetti or document. A calm dialog instead. */
export function buildJurisdictionNote(env: AnimEnv, focus: () => void) {
  const { q } = env;
  return gsap
    .timeline()
    .to(q('[data-a="dim"]'), { opacity: 0.6, duration: 0.6 })
    .set(q('[data-a="docLayer"]'), { autoAlpha: 1 })
    .fromTo(q('[data-a="calmNote"]'), { opacity: 0 }, { opacity: 1, duration: 0.6 })
    .call(focus);
}

function confetti(env: AnimEnv, x: number, y: number) {
  if (env.reduced) return;
  const bits = env.particles.spawn(60, "tc-confetti", (el, i) => {
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.background = env.theme.confetti[i % env.theme.confetti.length];
  });
  bits.forEach((el, i) => {
    gsap.to(el, {
      physics2D: { velocity: gsap.utils.random(70, 170), angle: gsap.utils.random(-150, -30), gravity: 260 },
      rotation: gsap.utils.random(-720, 720),
      duration: 1.8,
      delay: (i % 10) * 0.01,
      ease: "none",
      onComplete: () => env.particles.remove([el]),
    });
    gsap.to(el, { opacity: 0, duration: 0.3, delay: 1.5, ease: "steps(2)" });
  });
}
