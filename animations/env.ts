import { gsap, type Q } from "./register";
import type { SceneLayout } from "@/components/layout";
import type { Sfx } from "@/lib/sound";
import type { Theme } from "@/lib/themes";

export const MAX_PARTICLES = 80;

export interface AnimEnv {
  q: Q;
  layout: SceneLayout;
  reduced: boolean;
  sfx: (s: Sfx) => void;
  particles: ParticlePool;
  theme: Theme;
}

export function one(q: Q, sel: string): Element {
  const el = q(sel)[0];
  if (!el) throw new Error(`Missing scene element ${sel}`);
  return el;
}

/**
 * Creates short-lived particle elements in the effects layer, never more than
 * MAX_PARTICLES at once, and removes every one of them on cleanup.
 */
export class ParticlePool {
  private live = new Set<HTMLElement>();
  constructor(private getLayer: () => HTMLElement | null) {}

  spawn(count: number, className: string, init: (el: HTMLElement, i: number) => void): HTMLElement[] {
    const layer = this.getLayer();
    if (!layer) return [];
    const n = Math.max(0, Math.min(count, MAX_PARTICLES - this.live.size));
    const made: HTMLElement[] = [];
    for (let i = 0; i < n; i++) {
      const el = document.createElement("div");
      el.className = className;
      init(el, i);
      layer.appendChild(el);
      this.live.add(el);
      made.push(el);
    }
    return made;
  }

  remove(els: Iterable<HTMLElement>) {
    for (const el of els) {
      gsap.killTweensOf(el);
      el.remove();
      this.live.delete(el);
    }
  }

  clear() {
    this.remove([...this.live]);
  }

  get size() {
    return this.live.size;
  }
}

/** Reveal text character by character with SplitText. Returns the typing duration. */
export function typeOut(
  tl: gsap.core.Timeline,
  chars: Element[],
  at: number,
  opts: { maxDuration: number; sfx?: () => void },
): number {
  const n = chars.length;
  if (!n) return 0;
  const per = Math.min(0.03, Math.max(0.01, opts.maxDuration / n));
  tl.set(chars, { opacity: 0 }, 0);
  tl.to(chars, { opacity: 1, duration: 0.001, stagger: per, ease: "none" }, at);
  if (opts.sfx) {
    for (let i = 0; i < n; i += 3) tl.call(opts.sfx, [], at + i * per);
  }
  return n * per;
}
