/**
 * Tiny square-wave synth on the Web Audio API. No audio files.
 * Muted by default; the choice is remembered in localStorage.
 */

export type Sfx =
  | "type"
  | "hop"
  | "objection"
  | "gavel"
  | "stamp"
  | "fanfare"
  | "trombone"
  | "blip"
  | "whoosh";

const STORAGE_KEY = "tinycourt:sound";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = true;
const listeners = new Set<(muted: boolean) => void>();

export function loadMuted(): boolean {
  try {
    muted = window.localStorage.getItem(STORAGE_KEY) !== "on";
  } catch {
    muted = true;
  }
  return muted;
}

export function isMuted() {
  return muted;
}

export function setMuted(next: boolean) {
  muted = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? "off" : "on");
  } catch {
    /* storage unavailable: keep the in-memory choice */
  }
  if (!next) ensureContext();
  listeners.forEach((l) => l(muted));
}

export function onMutedChange(fn: (muted: boolean) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.18;
      master.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

interface ToneOpts {
  freq: number;
  to?: number;
  start?: number;
  dur: number;
  vol?: number;
  type?: OscillatorType;
  vibrato?: number;
}

function tone({ freq, to, start = 0, dur, vol = 0.6, type = "square", vibrato }: ToneOpts) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  if (vibrato) {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 6;
    lfoGain.gain.value = vibrato;
    lfo.connect(lfoGain).connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + dur);
  }
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.005);
  gain.gain.setValueAtTime(vol, t0 + dur * 0.7);
  gain.gain.linearRampToValueAtTime(0, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(start: number, dur: number, vol = 0.5, lowpass = 2000) {
  if (!ctx || !master || !noiseBuffer) return;
  const t0 = ctx.currentTime + start;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = lowpass;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
  src.stop(t0 + dur);
}

export function play(sfx: Sfx) {
  if (muted) return;
  if (!ensureContext()) return;
  switch (sfx) {
    case "type":
      tone({ freq: 520 + Math.random() * 260, dur: 0.03, vol: 0.25 });
      break;
    case "blip":
      tone({ freq: 880, dur: 0.05, vol: 0.3 });
      break;
    case "hop":
      tone({ freq: 300, to: 760, dur: 0.1, vol: 0.4 });
      break;
    case "whoosh":
      noise(0, 0.18, 0.25, 1200);
      break;
    case "objection":
      tone({ freq: 988, dur: 0.08, vol: 0.5 });
      tone({ freq: 740, start: 0.08, dur: 0.08, vol: 0.5 });
      tone({ freq: 1175, start: 0.16, dur: 0.22, vol: 0.5 });
      noise(0, 0.12, 0.35, 3000);
      break;
    case "gavel":
      tone({ freq: 160, to: 45, dur: 0.22, vol: 0.9 });
      noise(0, 0.16, 0.8, 900);
      tone({ freq: 140, to: 40, start: 0.09, dur: 0.18, vol: 0.5 });
      break;
    case "stamp":
      noise(0, 0.1, 0.7, 600);
      tone({ freq: 200, to: 70, dur: 0.12, vol: 0.6 });
      break;
    case "fanfare":
      [523, 659, 784].forEach((f, i) => tone({ freq: f, start: i * 0.1, dur: 0.1, vol: 0.45 }));
      tone({ freq: 1047, start: 0.3, dur: 0.4, vol: 0.5 });
      tone({ freq: 784, start: 0.3, dur: 0.4, vol: 0.25 });
      break;
    case "trombone":
      [392, 370, 349].forEach((f, i) =>
        tone({ freq: f, start: i * 0.32, dur: 0.3, vol: 0.4, type: "sawtooth" }),
      );
      tone({ freq: 330, to: 300, start: 0.96, dur: 0.9, vol: 0.4, type: "sawtooth", vibrato: 8 });
      break;
  }
}
