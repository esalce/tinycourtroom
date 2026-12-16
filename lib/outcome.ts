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

const P = "①"; // placeholders for a party's name, so names never read as guilt words
const D = "②";
const X = "③"; // a name both parties share: refers to neither for certain

const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Replace party names (longest first, whole words, any case) and role nouns with placeholders. */
function maskParties(text: string, parties?: Parties): string {
  let t = text;
  if (parties) {
    const p = parties.plaintiff.trim();
    const d = parties.defendant.trim();
    const same = p.toLowerCase() === d.toLowerCase();
    const names = (same ? [[p, X]] : [[p, P], [d, D]]).filter(([n]) => n).sort((a, b) => b[0].length - a[0].length);
    for (const [name, mark] of names) {
      t = t.replace(new RegExp(String.raw`(?<![\p{L}\p{N}])` + escape(name) + String.raw`(?![\p{L}\p{N}])`, "giu"), mark);
    }
  }
  return t.replace(/\bthe\s+plaintiff\b/gi, P).replace(/\bthe\s+defendant\b/gi, D);
}

/** Clauses: split at sentence ends, semicolons, colons and contrastive joins, never at commas. */
function clauses(text: string): string[] {
  return text.split(/[.;:!?]+|\s[—–]\s|\b(?:but|while|whereas)\b/i).map((c) => c.trim()).filter(Boolean);
}

/** A clause about the plaintiff alone: names the plaintiff and not the defendant (or a shared name). */
const aboutPlaintiffOnly = (clause: string) => clause.includes(P) && !clause.includes(D) && !clause.includes(X);

/**
 * Whether guilt wording in `text` disagrees with the outcome. Errs towards "yes"
 * when it cannot tell who a phrase is about: a false alarm only costs a joke,
 * because a correct plain line or headline replaces it.
 *
 * With `parties`, names are masked first (so "Innocent Smith" is a name, not a
 * verdict), and a phrase in a clause about the plaintiff alone is not held
 * against the defendant's outcome: when the plaintiff wins, "Eddie is not
 * guilty of hoarding" is consistent; when the defendant wins, "the plaintiff is
 * guilty of wasting time" is too.
 */
export function contradictsWinner(text: string, winner: Winner, parties?: Parties): boolean {
  for (const clause of clauses(maskParties(text, parties))) {
    const exempt = winner !== "both_guilty" && aboutPlaintiffOnly(clause);
    // Whole-group statements first, then remove them so their words are not read twice.
    const groupGuilty = new RegExp(NOBODY_INNOCENT.source, "i").test(clause);
    const groupNotGuilty = new RegExp(NOBODY_GUILTY.source, "i").test(clause);
    const rest = clause.replace(NOBODY_INNOCENT, " ").replace(NOBODY_GUILTY, " ");
    const notGuilty = groupNotGuilty || new RegExp(NOT_GUILTY.source, "i").test(rest);
    const guilty = groupGuilty || new RegExp(GUILTY.source, "i").test(rest.replace(NOT_GUILTY, " "));
    if (winner === "defendant" && guilty && !(exempt && !groupGuilty)) return true;
    if (winner !== "defendant" && notGuilty && !(exempt && !groupNotGuilty)) return true;
  }
  return false;
}

/**
 * Keep the sentences of `text` that agree with the winner. Returns `fallback`
 * when none does, so a known contradiction is never kept.
 */
export function consistentSentences(text: string, winner: Winner, parties: Parties | undefined, fallback: string): string {
  if (!contradictsWinner(text, winner, parties)) return text;
  const kept = (text.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [text]).map((x) => x.trim()).filter((x) => x && !contradictsWinner(x, winner, parties));
  return kept.length ? kept.join(" ") : fallback;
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

/** A holding that is always right, used when the model's own disagrees with its winner. */
export function fallbackHolding(winner: Winner): string {
  if (winner === "plaintiff") return "The Court rules for the plaintiff.";
  if (winner === "defendant") return "The Court rules for the defendant and dismisses the case.";
  return "The Court finds both parties share the fault.";
}
