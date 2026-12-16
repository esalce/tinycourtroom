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
 * written judgment come from `winner`, so a headline or spoken line that says
 * the opposite would contradict them on screen. These checks only look at
 * guilt wording, which can be read without judging the reasoning; reasoning
 * that points the other way is left as written (see the review notes).
 */
const NOT_GUILTY = /\b(?:not|isn['’]?t|wasn['’]?t|never)\s+(?:found\s+)?guilty\b|\binnocent\b|\bacquit(?:s|ted|tal)?\b|\bexonerat\w*\b/gi;
const GUILTY = /\bguilty\b/i;

/** Whether guilt wording in `text` disagrees with the outcome. Errs towards "yes": a false alarm only costs a joke. */
export function contradictsWinner(text: string, winner: Winner): boolean {
  const saysNotGuilty = new RegExp(NOT_GUILTY.source, "i").test(text);
  const saysGuilty = GUILTY.test(text.replace(NOT_GUILTY, " "));
  if (winner === "defendant") return saysGuilty;
  return saysNotGuilty;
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
