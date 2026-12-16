"use client";

import { useRef, type RefObject } from "react";
import { gsap, useGSAP } from "./register";
import { ParticlePool, type AnimEnv } from "./env";
import { buildAmbient, buildAsleep, buildFocusReaction, buildIdle } from "./idle";
import { buildTrial } from "./trial";
import { buildDeliberation } from "./deliberation";
import { buildJurisdictionNote, buildVerdict } from "./verdict";
import type { Phase } from "@/lib/caseMachine";
import type { Verdict } from "@/lib/schema";
import type { SceneLayout } from "@/components/layout";
import { play } from "@/lib/sound";
import type { Theme } from "@/lib/themes";

interface DirectorProps {
  rootRef: RefObject<HTMLElement | null>;
  phase: Phase;
  runId: number;
  /** Changes whenever the scene remounts (orientation, judge or theme). */
  sceneKey: string;
  layout: SceneLayout;
  theme: Theme;
  focusSide: "plaintiff" | "defendant" | null;
  verdict: Verdict | null;
  hasError: boolean;
  plaintiffName: string;
  defendantName: string;
  onTrialDone: () => void;
  onDeliberationDone: () => void;
  focusHeading: () => void;
}

const MEDIA = {
  reduce: "(prefers-reduced-motion: reduce)",
  full: "(prefers-reduced-motion: no-preference)",
};

/**
 * Runs the right GSAP sequence for each phase. Every sequence lives inside a
 * useGSAP context (and a gsap.matchMedia for reduced motion), so changing
 * phase reverts everything: no leftover sprites or particles.
 */
export function useCourtDirector(p: DirectorProps) {
  const latest = useRef(p);
  latest.current = p;
  const skipRef = useRef<(() => void) | null>(null);
  const particles = useRef<ParticlePool | null>(null);
  particles.current ??= new ParticlePool(
    () => p.rootRef.current?.querySelector<HTMLElement>('[data-a="fx"]') ?? null,
  );

  const makeEnv = (reduced: boolean): AnimEnv => ({
    q: gsap.utils.selector(p.rootRef),
    layout: latest.current.layout,
    reduced,
    sfx: play,
    particles: particles.current!,
    theme: latest.current.theme,
  });

  // Ambient: clouds, all phases.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MEDIA, (ctx) => buildAmbient(makeEnv(!!ctx.conditions?.reduce)));
      return () => mm.revert();
    },
    { scope: p.rootRef, dependencies: [p.sceneKey], revertOnUpdate: true },
  );

  // Idle + focus reactions while filing.
  useGSAP(
    () => {
      if (p.phase !== "FILING") return;
      const mm = gsap.matchMedia();
      mm.add(MEDIA, (ctx) => {
        const env = makeEnv(!!ctx.conditions?.reduce);
        const stop = buildIdle(env);
        if (p.focusSide) buildFocusReaction(env, p.focusSide);
        return stop;
      });
      return () => mm.revert();
    },
    { scope: p.rootRef, dependencies: [p.phase, p.focusSide, p.sceneKey], revertOnUpdate: true },
  );

  // Phase sequences.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MEDIA, (ctx) => {
        const env = makeEnv(!!ctx.conditions?.reduce);
        const L = latest.current;
        let done = false;
        const once = (fn: () => void) => () => {
          if (done) return;
          done = true;
          fn();
        };

        switch (p.phase) {
          case "IN_SESSION": {
            const finish = once(() => latest.current.onTrialDone());
            const tl = buildTrial(env);
            tl.eventCallback("onComplete", finish);
            skipRef.current = () => {
              tl.progress(1, true);
              env.particles.clear();
              finish();
            };
            break;
          }
          case "DELIBERATING": {
            const loop = buildDeliberation(env, {
              isReady: () => !!latest.current.verdict || latest.current.hasError,
              onDone: once(() => latest.current.onDeliberationDone()),
            });
            skipRef.current = loop.skip;
            break;
          }
          case "VERDICT": {
            const v = L.verdict;
            if (!v) break;
            if (v.outOfJurisdiction) {
              const tl = buildJurisdictionNote(env, L.focusHeading);
              skipRef.current = () => {
                tl.progress(1, true);
                latest.current.focusHeading();
              };
              break;
            }
            const tl = buildVerdict(env, {
              verdict: v,
              plaintiffName: L.plaintiffName,
              defendantName: L.defendantName,
              focusHeading: () => latest.current.focusHeading(),
              onComplete: () => env.particles.clear(),
            });
            skipRef.current = () => {
              tl.progress(1, true);
              env.particles.clear();
              latest.current.focusHeading();
            };
            break;
          }
          case "ERROR":
            buildAsleep(env);
            skipRef.current = null;
            break;
          default:
            skipRef.current = null;
        }
        return () => {
          skipRef.current = null;
          env.particles.clear();
        };
      });
      return () => {
        mm.revert();
        // Several beats tween the same properties; whatever order the revert runs in,
        // every phase must hand the next one characters standing in their resting pose.
        const q = gsap.utils.selector(p.rootRef);
        gsap.set(q('[data-a="plaintiff"], [data-a="defendant"], [data-a="jurorHead"], [data-a="body"]'), {
          clearProps: "transform,opacity",
        });
      };
    },
    { scope: p.rootRef, dependencies: [p.phase, p.runId, p.sceneKey], revertOnUpdate: true },
  );

  return {
    skip: () => skipRef.current?.(),
  };
}
