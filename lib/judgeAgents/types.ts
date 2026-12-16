export const JUDGE_IDS = ["biscuit", "mittens", "ribbit"] as const;
export type JudgeId = (typeof JUDGE_IDS)[number];

/**
 * One judge, defined as its own agent: who it is, how it reasons, the house
 * rules of its courtroom, and the biases it brings to the bench. The shared
 * charter (charter.ts) applies to every judge on top of this.
 */
export interface JudgeAgent {
  id: JudgeId;
  /** Display name, e.g. "Hon. Biscuit". */
  name: string;
  species: string;
  /** Title of office: what this judge is in the Tiny Court. */
  role: string;
  /** Short pitch shown in the judge picker. */
  blurb: string;
  /** Who this judge is, in a few sentences. */
  personality: string;
  /** How this judge talks: sentence length, register, verbal habits. */
  voice: string;
  /** How this judge works through a case. */
  deliberationStyle: string;
  /** Rules that only apply in this judge's courtroom. */
  houseRules: string[];
  /** Personal biases. Real, disclosed, and allowed to tip close cases. */
  biases: string[];
  /** A line this judge likes to say, to anchor the voice. */
  catchphrase: string;
}
