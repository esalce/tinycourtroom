/**
 * Tiny square-wave synth on the Web Audio API. No audio files.
 * Jingles are note arrays played through a per-season "flavor" (instruments
 * and percussion), so one melody sounds wintry, springy, disco and so on.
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
  | "whoosh"
  // Jingles (flavored by the active seasonal theme).
  | "start"
  | "page"
  | "theme"
  | "title"
  | "allRise"
  | "judgeEnters"
  | "deliberate"
  | "verdictWin"
  | "verdictBoth"
  | "deflate";

const STORAGE_KEY = "tinycourt:sound";

/** Seasonal flavor for jingles (sleigh bells in winter, and so on). */
let soundTheme = "winter";
export function setSoundTheme(id: string) {
  soundTheme = id;
}
export function getSoundTheme() {
  return soundTheme;
}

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

/** A struck note: instant attack, exponential decay. `blip` bends the pitch down into the note (steel drum). */
function pluck(freq: number, start: number, dur: number, vol = 0.4, type: OscillatorType = "triangle", blip = 0) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq * (1 + blip), t0);
  if (blip) osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.04);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(start: number, dur: number, vol = 0.5, cutoff = 2000, filterType: BiquadFilterType = "lowpass") {
  if (!ctx || !master || !noiseBuffer) return;
  const t0 = ctx.currentTime + start;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
  src.stop(t0 + dur);
}

/* ---------- instruments ---------- */

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function bell(freq: number, t: number, vol = 0.15) {
  pluck(freq, t, 0.6, vol, "triangle");
  pluck(freq * 4, t, 0.18, vol * 0.3, "sine");
}
function sleigh(t: number, vol = 0.1) {
  for (let k = 0; k < 3; k++) noise(t + k * 0.022, 0.05, vol, 6500, "highpass");
}
function hat(t: number, vol = 0.08) {
  noise(t, 0.04, vol, 7500, "highpass");
}
function kick(t: number, vol = 0.55) {
  tone({ freq: 130, to: 45, start: t, dur: 0.14, vol, type: "sine" });
  noise(t, 0.04, vol * 0.3, 300);
}
function chirp(t: number, vol = 0.1) {
  tone({ freq: 2300, to: 3400, start: t, dur: 0.05, vol, type: "sine" });
  tone({ freq: 2600, to: 3800, start: t + 0.07, dur: 0.05, vol, type: "sine" });
}

/* ---------- seasonal flavors ---------- */

/** [MIDI note or null for a rest, length in beats] */
type Note = [number | null, number];
/** f: Hz, t: start offset (s), d: note length (s), b: beat length (s) */
type Voice = (f: number, t: number, d: number, b: number) => void;

interface Flavor {
  /** Semitones the lead is moved by (autumn sits lower). */
  shift: number;
  lead: Voice;
  bass: Voice;
  /** Percussion for beat i. */
  beat: (t: number, i: number, b: number) => void;
  /** A short seasonal flourish. */
  sparkle: (t: number, vol?: number) => void;
  /** Signature motif played when this theme is picked. */
  motif: Note[];
}

const FLAVORS: Record<string, Flavor> = {
  // Sleigh bells and bright triangle bells.
  winter: {
    shift: 0,
    lead: (f, t, d) => {
      tone({ freq: f, start: t, dur: d * 0.85, vol: 0.2 });
      bell(f * 2, t, 0.1);
    },
    bass: (f, t, d) => tone({ freq: f, start: t, dur: d * 0.8, vol: 0.35, type: "triangle" }),
    beat: (t, _i, b) => {
      sleigh(t);
      sleigh(t + b / 2, 0.06);
    },
    sparkle: (t, v = 1) => [96, 100, 103, 108].forEach((m, k) => bell(hz(m), t + k * 0.05, 0.09 * v)),
    motif: [[84, 0.5], [91, 0.5], [88, 0.5], [96, 1.5]],
  },
  // Flute-y triangle with vibrato, birdie chirps.
  spring: {
    shift: 0,
    lead: (f, t, d) => tone({ freq: f, start: t, dur: d * 0.9, vol: 0.42, type: "triangle", vibrato: f * 0.012 }),
    bass: (f, t, d) => tone({ freq: f, start: t, dur: d * 0.5, vol: 0.28, type: "triangle" }),
    beat: (t, i) => {
      if (i % 4 === 3) chirp(t, 0.07);
    },
    sparkle: (t, v = 1) => {
      chirp(t, 0.1 * v);
      chirp(t + 0.18, 0.08 * v);
    },
    motif: [[79, 0.5], [83, 0.5], [86, 0.5], [84, 1.5]],
  },
  // Steel drum (fast-decay triangle with a pitch blip), bouncy bass, shaker.
  summer: {
    shift: 0,
    lead: (f, t, d) => {
      pluck(f, t, Math.max(0.25, d * 1.2), 0.45, "triangle", 0.06);
      pluck(f * 2, t, 0.12, 0.1, "sine");
    },
    bass: (f, t, d, b) => {
      for (let s = 0, k = 0; s < d - 1e-3; s += b / 2, k++) pluck(k % 2 ? f * 1.5 : f, t + s, b * 0.4, 0.22, "square");
    },
    beat: (t, _i, b) => noise(t + b / 2, 0.06, 0.07, 5000, "highpass"),
    sparkle: (t, v = 1) => [84, 88, 91].forEach((m, k) => pluck(hz(m), t + k * 0.07, 0.3, 0.35 * v, "triangle", 0.06)),
    motif: [[72, 0.5], [76, 0.5], [79, 0.25], [76, 0.25], [81, 1.5]],
  },
  // Warm and mellow: lower plucky square over triangle, woodblock.
  autumn: {
    shift: -12,
    lead: (f, t, d) => {
      pluck(f, t, d * 1.1 + 0.05, 0.2, "square");
      tone({ freq: f, start: t, dur: d * 0.9, vol: 0.22, type: "triangle" });
    },
    bass: (f, t, d) => tone({ freq: f, start: t, dur: d * 0.85, vol: 0.38, type: "triangle" }),
    beat: (t, i) => {
      if (i % 2 === 0) pluck(820, t, 0.06, 0.18, "triangle");
    },
    sparkle: (t, v = 1) => tone({ freq: 1100, to: 520, start: t, dur: 0.4, vol: 0.12 * v, type: "triangle", vibrato: 40 }),
    motif: [[69, 0.5], [67, 0.5], [64, 0.5], [62, 0.5], [64, 1]],
  },
  // Four-on-the-floor kick, octave bass, off-beat hi-hat.
  disco: {
    shift: 0,
    lead: (f, t, d) => tone({ freq: f, start: t, dur: d * 0.7, vol: 0.22 }),
    bass: (f, t, d, b) => {
      for (let s = 0, k = 0; s < d - 1e-3; s += b / 2, k++) pluck(k % 2 ? f * 2 : f, t + s, b * 0.4, 0.26, "square");
    },
    beat: (t, _i, b) => {
      kick(t);
      hat(t + b / 2);
    },
    sparkle: (t, v = 1) => {
      for (let k = 0; k < 4; k++) hat(t + k * 0.05, 0.06 * v);
      tone({ freq: 400, to: 1600, start: t, dur: 0.22, vol: 0.1 * v });
    },
    motif: [[60, 0.5], [72, 0.5], [60, 0.5], [70, 0.5], [79, 1]],
  },
};

function flavor(): Flavor {
  return FLAVORS[soundTheme] ?? FLAVORS.winter;
}

/* ---------- jingles (original melodies) ---------- */

interface Score {
  bpm: number;
  lead: Note[];
  bass?: Note[];
  /** Beats of percussion. */
  beats: number;
  /** Beat at which the seasonal sparkle plays, if any. */
  sparkleAt?: number;
}

const SCORES = {
  start: {
    bpm: 200,
    lead: [[67, 0.5], [72, 0.5], [76, 0.5], [79, 0.5], [76, 0.25], [79, 0.25], [84, 1.5]],
    bass: [[48, 1], [55, 1], [48, 2]],
    beats: 4,
    sparkleAt: 2.5,
  },
  title: {
    bpm: 160,
    lead: [
      [76, 0.5], [79, 0.5], [81, 0.5], [79, 0.5], [76, 0.5], [74, 0.25], [72, 0.25],
      [74, 0.5], [76, 0.5], [79, 1], [72, 1.5],
    ],
    bass: [[48, 1], [53, 1], [55, 1], [52, 1], [53, 1], [48, 1.5]],
    beats: 6,
    sparkleAt: 5,
  },
  allRise: {
    bpm: 220,
    lead: [[60, 0.25], [64, 0.25], [67, 0.25], [72, 1]],
    bass: [[48, 1.75]],
    beats: 2,
  },
  judgeEnters: {
    bpm: 180,
    lead: [[67, 0.75], [67, 0.25], [72, 1], [71, 0.5], [72, 0.5]],
    bass: [[48, 1], [43, 1], [48, 1]],
    beats: 3,
  },
  verdictWin: {
    bpm: 180,
    lead: [[72, 0.5], [76, 0.5], [79, 0.5], [84, 0.5], [79, 0.25], [84, 1.75]],
    bass: [[48, 1], [53, 1], [55, 1], [48, 1]],
    beats: 4,
    sparkleAt: 2.5,
  },
} satisfies Record<string, Score>;

function seq(notes: Note[], b: number, voice: Voice, shift = 0) {
  let t = 0;
  for (const [m, len] of notes) {
    if (m !== null) voice(hz(m + shift), t, len * b, b);
    t += len * b;
  }
}

function jingle(s: Score) {
  const f = flavor();
  const b = 60 / s.bpm;
  seq(s.lead, b, f.lead, f.shift);
  if (s.bass) seq(s.bass, b, f.bass);
  for (let i = 0; i < s.beats; i++) f.beat(i * b, i, b);
  if (s.sparkleAt !== undefined) f.sparkle(s.sparkleAt * b);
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
    case "page":
      noise(0, 0.12, 0.18, 2500, "bandpass");
      tone({ freq: 1300, to: 1900, start: 0.04, dur: 0.07, vol: 0.18, type: "triangle" });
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
      trombone();
      break;
    case "deflate":
      tone({ freq: 330, to: 140, dur: 0.7, vol: 0.28, type: "sawtooth", vibrato: 10 });
      break;
    case "start":
    case "title":
    case "allRise":
    case "judgeEnters":
    case "verdictWin":
      jingle(SCORES[sfx]);
      break;
    case "theme": {
      const f = flavor();
      jingle({ bpm: 240, lead: f.motif, bass: [[48, 1], [55, 1], [48, 1]], beats: 3, sparkleAt: 2 });
      break;
    }
    case "deliberate": {
      // Soft thinking hum and a tick-tock, with a tiny seasonal flourish.
      tone({ freq: 110, dur: 1.3, vol: 0.1, type: "triangle", vibrato: 3 });
      for (let i = 0; i < 4; i++) pluck(i % 2 ? 700 : 950, i * 0.3, 0.07, 0.16, "triangle");
      flavor().sparkle(1.25, 0.6);
      break;
    }
    case "verdictBoth": {
      const f = flavor();
      trombone();
      for (let i = 0; i < 3; i++) f.beat(i * 0.32, i, 0.32);
      f.sparkle(1.95, 0.8);
      break;
    }
  }
}

function trombone() {
  [392, 370, 349].forEach((f, i) => tone({ freq: f, start: i * 0.32, dur: 0.3, vol: 0.4, type: "sawtooth" }));
  tone({ freq: 330, to: 300, start: 0.96, dur: 0.9, vol: 0.4, type: "sawtooth", vibrato: 8 });
}
