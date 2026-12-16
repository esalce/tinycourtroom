import type { Verdict } from "./schema";

/**
 * How each outcome is announced. The defendant is the one accused, so the
 * reveal finds the defendant guilty or not guilty; a plaintiff who loses is
 * never called guilty, because they were not on trial. The written opinion
 * (VerdictDocument) states the same judgment.
 */
type Winner = Verdict["winner"];

/** When both parties share a name, say which role is meant. */
function samePerson(plaintiff: string, defendant: string) {
  return plaintiff.trim().toLowerCase() === defendant.trim().toLowerCase();
}

export function revealText(winner: Winner, plaintiff: string, defendant: string) {
  const accused = samePerson(plaintiff, defendant) ? "THE DEFENDANT" : defendant.toUpperCase();
  const label = "THE COURT FINDS";
  if (winner === "plaintiff") return { label, name: `${accused}: GUILTY` };
  if (winner === "defendant") return { label, name: `${accused}: NOT GUILTY` };
  return { label, name: "BOTH GUILTY" };
}

/** The plain sentence for screen readers: the finding, then who gets judgment. */
export function outcomeSentence(winner: Winner, plaintiff: string, defendant: string): string {
  if (winner === "plaintiff") {
    return `The defendant, ${defendant}, is found guilty. Judgment for the plaintiff, ${plaintiff}.`;
  }
  if (winner === "defendant") {
    return `The defendant, ${defendant}, is found not guilty, and the plaintiff ${plaintiff}'s case is dismissed. Judgment for the defendant, ${defendant}.`;
  }
  return `Both parties, ${plaintiff} and ${defendant}, are found guilty.`;
}

/*
 * Guarding the model's own words against its own winner. The reveal and the
 * written judgment come from `winner`, so a headline, spoken line, holding or
 * conclusion that says the opposite would contradict them on screen. These
 * checks read guilt wording only, which can be read without judging the
 * reasoning. They are a pattern match, not an understanding of the sentence:
 * see the limits pinned in tests/outcomeConsistency.test.ts.
 */
export interface Parties {
  plaintiff: string;
  defendant: string;
}

// Words that may sit between a negation and "guilty": "not, in fact, guilty".
const FILLER = String.raw`(?:\s*,?\s*(?:found|proven|proved|held|been|in\s+fact|actually|really|legally|at\s+all)\b)*\s*,?\s*`;
// "Neither party is innocent" means both are guilty; "no one is guilty" the opposite.
const NOBODY = String.raw`\b(?:no\s*one|nobody|neither(?:\s+(?:party|of\s+(?:you|them)))?)\s+(?:is|was|are|were)\s+(?:found\s+)?`;
const NOBODY_INNOCENT = new RegExp(NOBODY + String.raw`(?:innocent|blameless|guiltless)\b`, "gi");
const NOBODY_GUILTY = new RegExp(NOBODY + String.raw`(?:guilty|at\s+fault|to\s+blame|culpable)\b`, "gi");
const NOT_GUILTY = new RegExp(
  String.raw`(?:\bnot|n['’]t|\b(?:isnt|wasnt|arent|werent)|\bnever)` + FILLER + String.raw`(?:guilty|at\s+fault|to\s+blame|culpable)\b` +
    String.raw`|\binnocent\b|\bguiltless\b|\bblameless\b|\bacquit(?:s|ted|tal)?\b|\bexonerat\w*\b|\bcleared\s+of\b|\bwalks?\s+free\b`,
  "gi",
);
const GUILTY = /\bguilty\b(?!\s+pleasures?\b)|\bculpable\b|\bat\s+fault\b|\bto\s+blame\b/gi;

type Role = "P" | "D" | "X"; // plaintiff, defendant, or a name both parties share

/** Where a party is named in the text: a range of the original string, never a copy of it. */
export interface PartySpan {
  start: number;
  end: number;
  role: Role;
}

const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const nameRe = (name: string) => new RegExp(String.raw`(?<![\p{L}\p{N}])` + escape(name) + String.raw`(?![\p{L}\p{N}])`, "giu");

/**
 * Every place a party is named, as ranges of `text`: each name as a whole word
 * in any case, and "the plaintiff" / "the defendant". Where ranges overlap the
 * longer one wins, then the earlier; one range matched by both names belongs
 * to neither for certain. Nothing is removed from or added to the text, so two
 * names that differ by any character, private-use characters included, stay
 * two names.
 */
export function partySpans(text: string, parties?: Parties): PartySpan[] {
  const found: PartySpan[] = [];
  const add = (re: RegExp, role: Role) => {
    for (const m of text.matchAll(re)) found.push({ start: m.index, end: m.index + m[0].length, role });
  };
  if (parties) {
    const p = parties.plaintiff.trim();
    const d = parties.defendant.trim();
    if (p && d && p.toLowerCase() === d.toLowerCase()) add(nameRe(p), "X");
    else {
      if (p) add(nameRe(p), "P");
      if (d) add(nameRe(d), "D");
    }
  }
  add(/\bthe\s+plaintiff\b/gi, "P");
  add(/\bthe\s+defendant\b/gi, "D");
  found.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const kept: PartySpan[] = [];
  for (const s of found) {
    const same = kept.find((k) => k.start === s.start && k.end === s.end);
    if (same) {
      if (same.role !== s.role) same.role = "X";
    } else if (!kept.some((k) => s.start < k.end && k.start < s.end)) kept.push(s);
  }
  return kept.sort((a, b) => a.start - b.start);
}

/**
 * A copy of `text` of the same length in which each party's name is a run of
 * "X". It is only read, to find guilt wording and boundaries, so a name never
 * reads as a verdict ("Innocent Smith") and positions in it are positions in
 * the original. A run of X is a word of its own, so it cannot join the words
 * around it into a new phrase, and it is never one of the filler words allowed
 * between "not" and "guilty".
 */
function maskNames(text: string, spans: PartySpan[]): string {
  let out = "";
  let at = 0;
  for (const s of spans) {
    out += text.slice(at, s.start) + "X".repeat(s.end - s.start);
    at = s.end;
  }
  return out + text.slice(at);
}

// Full stops inside abbreviations: times, Latin shorthand and titles.
const ABBREVIATION = /\b(?:a\.m|p\.m|e\.g|i\.e|etc|vs|mr|mrs|ms|mx|dr|prof|st|jr|sr|no(?=\.\s*\d))\./gi;
// "a.m.", "p.m." and "etc." may also end a sentence (it takes no second full stop): read as a
// boundary, never cut at, when a capitalised word follows that does not carry the time on.
const MAY_END = /^(?:a\.m|p\.m|etc)\.$/i;
const NEXT_WORD = /^["'”’)\]]*\s+(\p{Lu}[\p{L}]*)/u;
const CONTINUES_TIME = new RegExp(
  String.raw`^(?:[A-Z]{1,4}T|UTC|GMT|Z|Eastern|Central|Mountain|Pacific|Atlantic|Alaska|Hawaii|Standard|Daylight|Local|Sharp|` +
    String.raw`Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Today|Tomorrow|Tonight|` +
    String.raw`Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|January|February|March|April|May|June|July|August|September|October|November|December)$`,
);
// A sentence ends at . ! or ? (and any closing quotes or brackets), then space, then a character that is not lower case.
const SENTENCE_END = /[.!?]+["'”’)\]]*(\s+)(?=[^\s\p{Ll}])/gu;
// Inside a sentence: semicolons, colons (not in times like 2:30) and contrastive joins, never commas.
// The empty group marks where the next clause starts: the whole break is left out of both.
const CLAUSE_BREAK_CUT = /(?:;|(?<!\d):(?!\d)|\s[—–]\s|\b(?:but|while|whereas)\b)()/gi;
// A single full stop, ! or ? straight before a lower-case word: usually a sentence
// whose next word lost its capital, sometimes an abbreviation not listed above.
const SOFT_END = /(?:[!?]+|(?<!\.)\.(?!\.))(\s+)(?=\p{Ll})/gu;

type Range = [number, number];
type Cut = [number, number]; // end of one piece, start of the next

/** The masked copy with every abbreviation dot hidden, same length. */
const guardDots = (masked: string) => masked.replace(ABBREVIATION, (m) => m.replace(/\./g, "_"));

function cutsOf(text: string, [a, b]: Range, re: RegExp): Cut[] {
  return [...text.slice(a, b).matchAll(re)].map((m) => [a + m.index + m[0].length - m[1].length, a + m.index + m[0].length]);
}

function splitAt([a, b]: Range, cuts: Cut[]): Range[] {
  const out: Range[] = [];
  let start = a;
  for (const [end, next] of [...cuts].sort((x, y) => x[0] - y[0])) {
    if (end < start) continue;
    out.push([start, end]);
    start = next;
  }
  out.push([start, b]);
  return out;
}

const nonBlank = (masked: string) => ([a, b]: Range) => masked.slice(a, b).trim() !== "";

/**
 * Sentence ranges of the original text: the only places a sentence may be cut
 * out of the holding or conclusion. Found on the masked copy with abbreviation
 * dots hidden, so a name ("Yahoo! Inc.") or "a.m." never ends one; a break
 * needs . ! or ? (and any closing quotes or brackets), space, then a character
 * that is not lower case.
 */
function sentenceRanges(masked: string): Range[] {
  const guard = guardDots(masked);
  return splitAt([0, masked.length], cutsOf(guard, [0, masked.length], SENTENCE_END)).filter(nonBlank(masked));
}

/**
 * Within one sentence, the pieces read separately: probable sentence ends the
 * cutting above leaves alone. "a.m.", "p.m." and "etc." end a piece before a
 * capitalised word that does not carry the time on (a party's name counts as
 * capitalised, however it was typed); a single . ! or ? ends one before a
 * lower-case word.
 */
function pieceRanges(masked: string, range: Range): Range[] {
  const guard = guardDots(masked);
  const cuts = cutsOf(guard, range, SOFT_END);
  const [a, b] = range;
  for (const m of masked.slice(a, b).matchAll(ABBREVIATION)) {
    if (!MAY_END.test(m[0])) continue;
    const at = a + m.index + m[0].length;
    const next = NEXT_WORD.exec(masked.slice(at, b));
    if (next && !CONTINUES_TIME.test(next[1])) cuts.push([at, at + next[0].length - next[1].length]);
  }
  return splitAt(range, cuts).filter(nonBlank(masked));
}

function clauseRanges(masked: string, range: Range): Range[] {
  return splitAt(range, cutsOf(masked, range, CLAUSE_BREAK_CUT)).filter(nonBlank(masked));
}

/** Sentences of `text`, each an exact slice of it (trimmed). Abbreviations and times never end one. */
export function sentences(text: string, parties?: Parties): string[] {
  const masked = maskNames(text, partySpans(text, parties));
  return sentenceRanges(masked).map(([a, b]) => text.slice(a, b).trim());
}

// Every word the outcome patterns read. A name made only of these ("Innocent", "Not",
// "Never", "No One") can be the party or the verdict; each use is decided on its own.
const OUTCOME_WORD = new RegExp(
  String.raw`^(?:not|never|isnt|wasnt|arent|werent|innocent|guiltless|blameless|guilty|culpable|acquit|acquits|acquitted|acquittal|exonerat\w*|` +
    String.raw`cleared|walk|walks|free|fault|blame|found|proven|proved|held|been|actually|really|legally|fact|no|one|nobody|neither|party)$`,
  "i",
);
const isOutcomeName = (name: string) => name.split(/[\s\p{P}]+/u).filter(Boolean).every((w) => OUTCOME_WORD.test(w));
// A verb that puts the following word in the predicate: "is innocent", "Found Innocent", "was never guilty".
const PREDICATE_LEAD = /\b(?:is|was|are|were|be|been|being|found|held|declared|ruled|deemed|proven|proved|remains?|stays?|seems?|looks?|appears?|walks?)\s+(?:(?:not|never|actually|really|legally|truly|entirely|completely|totally|wholly|clearly|plainly)\s+)*$/i;
const OUTCOME_ANY = new RegExp([NOBODY_INNOCENT.source, NOBODY_GUILTY.source, NOT_GUILTY.source, GUILTY.source].join("|"), "gi");

/**
 * Which party-name ranges in [a, b) are used as outcome words rather than as
 * the party. Only names made of outcome words can be; a use counts as the word
 * when an outcome phrase covers it and either reaches past it ("not guilty"
 * with a party called "Not") or follows a verb of finding ("is innocent" with a
 * party called "Innocent"). Elsewhere, as a subject or object, it is the party.
 */
function usedAsWords(text: string, masked: string, spans: PartySpan[], [a, b]: Range): Set<PartySpan> {
  const words = new Set<PartySpan>();
  const candidates = spans.filter((s) => a <= s.start && s.end <= b && isOutcomeName(text.slice(s.start, s.end)));
  if (!candidates.length) return words;
  let open = masked;
  for (const s of candidates) open = open.slice(0, s.start) + text.slice(s.start, s.end) + open.slice(s.end);
  const clause = open.slice(a, b);
  for (const m of clause.matchAll(OUTCOME_ANY)) {
    const [ms, me] = [a + m.index, a + m.index + m[0].length];
    for (const s of candidates) {
      if (s.end <= ms || me <= s.start) continue;
      const reachesPast = ms < s.start || s.end < me;
      if (reachesPast || PREDICATE_LEAD.test(open.slice(a, s.start))) words.add(s);
    }
  }
  return words;
}

function clauseContradicts(text: string, masked: string, allSpans: PartySpan[], [a, b]: Range, winner: Winner): boolean {
  const words = usedAsWords(text, masked, allSpans, [a, b]);
  const spans = allSpans.filter((s) => !words.has(s));
  let read = masked;
  for (const s of words) read = read.slice(0, s.start) + text.slice(s.start, s.end) + read.slice(s.end);
  const roles = new Set(spans.filter((s) => s.start < b && a < s.end).map((s) => s.role));
  // A clause about the plaintiff alone: names the plaintiff and not the defendant (or a shared name).
  const exempt = winner !== "both_guilty" && roles.has("P") && !roles.has("D") && !roles.has("X");
  const clause = read.slice(a, b);
  // Whole-group statements first, then remove them so their words are not read twice.
  const groupGuilty = new RegExp(NOBODY_INNOCENT.source, "i").test(clause);
  const groupNotGuilty = new RegExp(NOBODY_GUILTY.source, "i").test(clause);
  const rest = clause.replace(NOBODY_INNOCENT, " ").replace(NOBODY_GUILTY, " ");
  const notGuilty = groupNotGuilty || new RegExp(NOT_GUILTY.source, "i").test(rest);
  const guilty = groupGuilty || new RegExp(GUILTY.source, "i").test(rest.replace(NOT_GUILTY, " "));
  if (winner === "defendant" && guilty && !(exempt && !groupGuilty)) return true;
  if (winner !== "defendant" && notGuilty && !(exempt && !groupNotGuilty)) return true;
  return false;
}

function sentenceContradicts(text: string, masked: string, spans: PartySpan[], range: Range, winner: Winner): boolean {
  return pieceRanges(masked, range).some((p) => clauseRanges(masked, p).some((c) => clauseContradicts(text, masked, spans, c, winner)));
}

/**
 * Whether guilt wording in `text` disagrees with the outcome. Errs towards "yes"
 * when it cannot tell who a phrase is about: a false alarm only costs a joke,
 * because a correct plain line or headline replaces it.
 *
 * With `parties`, names are read as names (so "Innocent Smith" is not a
 * verdict), and a phrase in a clause about the plaintiff alone is not held
 * against the defendant's outcome: when the plaintiff wins, "Eddie is not
 * guilty of hoarding" is consistent; when the defendant wins, "the plaintiff is
 * guilty of wasting time" is too.
 */
export function contradictsWinner(text: string, winner: Winner, parties?: Parties): boolean {
  const spans = partySpans(text, parties);
  const masked = maskNames(text, spans);
  return sentenceRanges(masked).some((r) => sentenceContradicts(text, masked, spans, r, winner));
}

/**
 * Keep the sentences of `text` that agree with the winner, each exactly as
 * written. Returns `fallback` when none does, so a known contradiction is never kept.
 */
export function consistentSentences(text: string, winner: Winner, parties: Parties | undefined, fallback: string): string {
  const spans = partySpans(text, parties);
  const masked = maskNames(text, spans);
  const ranges = sentenceRanges(masked);
  const kept = ranges.filter((r) => !sentenceContradicts(text, masked, spans, r, winner));
  if (kept.length === ranges.length) return text;
  return kept.length ? kept.map(([a, b]) => text.slice(a, b).trim()).join(" ") : fallback;
}

/** A plain headline that is always right, used when the model's own disagrees with its winner. */
export function fallbackHeadline(winner: Winner): string {
  if (winner === "plaintiff") return "Court Rules for the Plaintiff";
  if (winner === "defendant") return "Court Rules for the Defendant; Case Dismissed";
  return "Both Parties Found at Fault";
}

/** A spoken line that is always right, used when every line the judge wrote contradicts the winner. */
export function fallbackLine(winner: Winner): string {
  if (winner === "plaintiff") return "And so, the Court rules for the plaintiff.";
  if (winner === "defendant") return "And so, the Court rules for the defendant, and the case is dismissed.";
  return "And so, the Court finds both parties at fault.";
}

/** A conclusion that is always right and differs from the fallback holding, so the opinion never repeats itself. */
export function fallbackConclusion(winner: Winner): string {
  if (winner === "plaintiff") return "Judgment is entered for the plaintiff.";
  if (winner === "defendant") return "Judgment is entered for the defendant, and the case is closed.";
  return "Judgment is entered against both parties in equal measure.";
}

/** A holding that is always right, used when the model's own disagrees with its winner. */
export function fallbackHolding(winner: Winner): string {
  if (winner === "plaintiff") return "The Court rules for the plaintiff.";
  if (winner === "defendant") return "The Court rules for the defendant and dismisses the case.";
  return "The Court finds both parties share the fault.";
}
