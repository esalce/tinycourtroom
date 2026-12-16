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
