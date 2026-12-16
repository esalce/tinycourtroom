import { describe, expect, it } from "vitest";
import { consistentSentences, contradictsWinner, fallbackHeadline, fallbackHolding, fallbackLine, outcomeSentence, revealText } from "@/lib/outcome";
import { finalizeVerdict, ModelVerdictSchema, WINNERS, type ModelVerdict } from "@/lib/schema";
import { mockModelVerdict } from "@/lib/mockVerdict";
import { LENGTH_LIMITS } from "@/lib/judgeAgents/charter";
import { z } from "zod";

const base = (): ModelVerdict =>
  mockModelVerdict({
    dispute: "Who ate the last dumpling",
    plaintiff: { name: "Eddie", argument: "I paid for the dumplings and was saving the last one." },
    defendant: { name: "Sam", argument: "It sat unclaimed for forty minutes in a shared fridge." },
    judge: "ribbit",
  });

describe("contradictsWinner", () => {
  it.each([
    ["Sam Found Guilty of Dumpling Theft", "defendant", true],
    ["Sam Found Guilty of Dumpling Theft", "plaintiff", false],
    ["Sam Found Guilty of Dumpling Theft", "both_guilty", false],
    ["Sam Not Guilty: The Fridge Is Fair Game", "plaintiff", true],
    ["Sam Not Guilty: The Fridge Is Fair Game", "both_guilty", true],
    ["Sam Not Guilty: The Fridge Is Fair Game", "defendant", false],
    ["Sam isn't guilty, says the frog", "plaintiff", true],
    ["Sam Acquitted", "plaintiff", true],
    ["Sam Is Innocent", "both_guilty", true],
    ["Sam Exonerated", "defendant", false],
    ["Both Parties Found Guilty as Charged", "both_guilty", false],
    ["Both Parties Found Guilty as Charged", "defendant", true],
    ["Dumpling Law Clarified Forever", "plaintiff", false],
    ["Dumpling Law Clarified Forever", "defendant", false],
    ["Dumpling Law Clarified Forever", "both_guilty", false],
    ["Guiltyish Vibes Only", "defendant", false],
  ] as const)("%j with winner %s: %s", (text, winner, expected) => {
    expect(contradictsWinner(text, winner)).toBe(expected);
  });

  it("the fallback headlines fit, never contradict, and never name a party", () => {
    for (const w of WINNERS) {
      const h = fallbackHeadline(w);
      expect(h.length).toBeLessThanOrEqual(60);
      expect(contradictsWinner(h, w)).toBe(false);
    }
  });
});

describe("finalizeVerdict keeps the model's words in line with its winner", () => {
  it("replaces a headline that contradicts the winner, for every outcome", () => {
    const cases = [
      ["defendant", "Sam Found Guilty of Dumpling Theft"],
      ["plaintiff", "Sam Not Guilty, Fridge Declared Free"],
      ["both_guilty", "Everyone Acquitted, Go Home"],
    ] as const;
    for (const [winner, headline] of cases) {
      const v = finalizeVerdict({ ...base(), winner, headline });
      expect(v.headline).toBe(fallbackHeadline(winner));
    }
  });

  it("keeps a consistent headline as written", () => {
    const v = finalizeVerdict({ ...base(), winner: "plaintiff", headline: "Sam Guilty of Fridge Crimes" });
    expect(v.headline).toBe("Sam Guilty of Fridge Crimes");
  });

  it("drops spoken lines that contradict the winner and keeps the rest in order", () => {
    const monologue = ["Line one about the fridge.", "Sam is not guilty, plainly.", "Line three about the label."];
    const v = finalizeVerdict({ ...base(), winner: "plaintiff", monologue });
    expect(v.monologue).toEqual(["Line one about the fridge.", "Line three about the label."]);
  });

  it.each(WINNERS)("winner %s: when every line contradicts, one plain correct line replaces them", (winner) => {
    const contradiction = winner === "defendant" ? ["Sam is guilty.", "Guilty, guilty, guilty."] : ["Sam is not guilty.", "Truly innocent."];
    const v = finalizeVerdict({ ...base(), winner, monologue: contradiction });
    expect(v.monologue).toEqual([fallbackLine(winner)]);
    expect(contradictsWinner(v.monologue[0], winner)).toBe(false);
  });

  it("a sole contradictory line is replaced, not kept", () => {
    const v = finalizeVerdict({ ...base(), winner: "defendant", monologue: ["Sam, you are guilty of fridge crimes."] });
    expect(v.monologue).toEqual([fallbackLine("defendant")]);
  });

  it("the fallback lines fit the line limit, name no party, and say no guilt word", () => {
    for (const w of WINNERS) {
      const line = fallbackLine(w);
      expect(line.length).toBeLessThanOrEqual(170);
      expect(line).not.toMatch(/guilty/i);
      expect(contradictsWinner(line, w)).toBe(false);
    }
  });

  it("the reveal, headline and spoken lines never disagree for the mock judge", () => {
    for (const winner of WINNERS) {
      const v = finalizeVerdict({ ...base(), winner });
      expect(contradictsWinner(v.headline, winner)).toBe(false);
      for (const line of v.monologue) expect(contradictsWinner(line, winner)).toBe(false);
      expect(revealText(winner, "Eddie", "Sam").name).toBeTruthy();
    }
  });
});

describe("the model is told the same rules", () => {
  it("the headline schema and length rules say it must agree with the winner", () => {
    const schema = JSON.stringify(z.toJSONSchema(ModelVerdictSchema));
    expect(schema).toContain("agreeing with the winner");
    expect(LENGTH_LIMITS).toContain("agreeing with the winner");
  });

  it("describes both_guilty the same way in the schema and the charter", () => {
    const schema = JSON.stringify(z.toJSONSchema(ModelVerdictSchema));
    expect(schema).toContain("only when fault is genuinely shared, and then say how it splits");
    expect(schema).not.toContain("truly indefensible");
  });
});

describe("both, tie and name edge cases", () => {
  it("both_guilty: 'not guilty' anywhere contradicts, 'guilty' does not", () => {
    expect(contradictsWinner("Neither Party Is Innocent Here", "both_guilty")).toBe(false); // "neither ... innocent" means both guilty
    expect(contradictsWinner("Both Guilty; Fridge Shared", "both_guilty")).toBe(false);
    const v = finalizeVerdict({ ...base(), winner: "both_guilty", headline: "Nobody Acquitted Today", monologue: ["Both of you fell short."] });
    expect(v.headline).toBe(fallbackHeadline("both_guilty"));
    expect(v.monologue).toEqual(["Both of you fell short."]);
  });

  it("a tie in the mock judge resolves to a real outcome that stays consistent", () => {
    // Equal arguments: the mock rules both_guilty or for the defendant (the plaintiff carries the burden).
    const v = mockModelVerdict({
      dispute: "Whose turn to water the plant",
      plaintiff: { name: "Ari", argument: "It was your turn to water it." },
      defendant: { name: "Bo", argument: "It was your turn to water it." },
      judge: "biscuit",
    });
    expect(["both_guilty", "defendant"]).toContain(v.winner);
    const final = finalizeVerdict(v);
    expect(contradictsWinner(final.headline, v.winner)).toBe(false);
  });

  it("identical names: the reveal and sentence say which role is meant", () => {
    expect(revealText("plaintiff", "Sam", "sam ").name).toBe("THE DEFENDANT: GUILTY");
    expect(revealText("defendant", "Sam", "Sam").name).toBe("THE DEFENDANT: NOT GUILTY");
    expect(outcomeSentence("defendant", "Sam", "Sam")).toContain("Judgment for the defendant, Sam.");
  });

  it("overlapping names do not affect the check, which reads guilt words only", () => {
    expect(revealText("plaintiff", "Sam", "Sam B").name).toBe("SAM B: GUILTY");
    const v = finalizeVerdict({ ...base(), winner: "plaintiff", headline: "Sam B Owes Sam a Dumpling" });
    expect(v.headline).toBe("Sam B Owes Sam a Dumpling");
  });

  it("the 24-character name limit fits the reveal text without truncation", () => {
    const long = "Bartholomew Fitzwilliam";
    expect(revealText("defendant", "Eddie", long).name).toBe(`${long.toUpperCase()}: NOT GUILTY`);
  });
});

// Eddie is the plaintiff and Sam the defendant throughout, as in base().
const EDDIE_SAM = { plaintiff: "Eddie", defendant: "Sam" };

describe("reviewed false alarms that are now read correctly", () => {
  it.each([
    ["Sam is guilty; Eddie is not guilty of hoarding.", "plaintiff"],
    ["Eddie Not Guilty of Hoarding", "plaintiff"],
    ["The plaintiff is not guilty of anything but impatience.", "plaintiff"],
    ["The plaintiff is guilty of wasting the Court's time.", "defendant"],
    ["Eddie, you are guilty of a dramatic filing.", "defendant"],
    ["A Guilty Pleasure, Lawfully Eaten", "defendant"],
    ["Guilty pleasures are not crimes.", "defendant"],
    ["Neither party is innocent here.", "both_guilty"],
  ] as const)("%j with winner %s is consistent", (text, winner) => {
    expect(contradictsWinner(text, winner, EDDIE_SAM)).toBe(false);
  });

  it("a name with a guilt word is a name, not a verdict", () => {
    const parties = { plaintiff: "Innocent Smith", defendant: "Guilty Gary" };
    expect(contradictsWinner("Innocent Smith Wins the Fridge War", "plaintiff", parties)).toBe(false);
    expect(contradictsWinner("Guilty Gary Walks Away With the Last Dumpling", "defendant", parties)).toBe(false);
    expect(contradictsWinner("Guilty Gary is not guilty.", "defendant", parties)).toBe(false);
    // ...but a real phrase about the defendant still counts.
    expect(contradictsWinner("Guilty Gary is not guilty.", "plaintiff", parties)).toBe(true);
    const v = finalizeVerdict(
      { ...base(), winner: "plaintiff", headline: "Innocent Smith Wins the Fridge War", monologue: ["Innocent Smith, the fridge is yours.", "Guilty Gary, pay up."] },
      parties,
    );
    expect(v.headline).toBe("Innocent Smith Wins the Fridge War");
    expect(v.monologue).toEqual(["Innocent Smith, the fridge is yours.", "Guilty Gary, pay up."]);
  });

  it("overlapping names: the longer name is matched first, so 'Sam B' is not read as 'Sam'", () => {
    const parties = { plaintiff: "Sam", defendant: "Sam B" };
    expect(contradictsWinner("Sam is not guilty of hoarding.", "plaintiff", parties)).toBe(false); // the plaintiff
    expect(contradictsWinner("Sam B is not guilty.", "plaintiff", parties)).toBe(true); // the defendant
  });

  it("identical names cannot be told apart, so a phrase about either still counts", () => {
    const parties = { plaintiff: "Sam", defendant: "sam" };
    expect(contradictsWinner("Sam is not guilty of hoarding.", "plaintiff", parties)).toBe(true);
    expect(contradictsWinner("The plaintiff is not guilty of hoarding.", "plaintiff", parties)).toBe(false);
  });
});

describe("reviewed misses that are now caught", () => {
  it.each([
    ["Sam is n't guilty.", "plaintiff"],
    ["Sam is not, in fact, guilty.", "plaintiff"],
    ["Sam has never been found guilty.", "plaintiff"],
    ["Sam is guiltless.", "plaintiff"],
    ["Sam is blameless.", "plaintiff"],
    ["Sam is cleared of all charges.", "plaintiff"],
    ["Sam walks free.", "plaintiff"],
    ["Sam is not at fault.", "plaintiff"],
    ["No one is guilty here.", "plaintiff"],
    ["Nobody is guilty here.", "both_guilty"],
    ["Neither of you is guilty.", "both_guilty"],
    ["Sam is culpable.", "defendant"],
    ["Sam is at fault.", "defendant"],
    ["Sam is to blame.", "defendant"],
    ["Neither party is innocent.", "defendant"],
  ] as const)("%j with winner %s contradicts", (text, winner) => {
    expect(contradictsWinner(text, winner, EDDIE_SAM)).toBe(true);
    expect(contradictsWinner(text, winner)).toBe(true); // also without names
  });

  it("a clause naming both parties is not attributed: it still counts", () => {
    expect(contradictsWinner("Eddie says Sam is not guilty.", "plaintiff", EDDIE_SAM)).toBe(true);
    expect(contradictsWinner("Sam is not guilty, Eddie is.", "plaintiff", EDDIE_SAM)).toBe(true);
  });

  it("both_guilty: a not-guilty phrase about either party contradicts", () => {
    expect(contradictsWinner("Eddie is not guilty.", "both_guilty", EDDIE_SAM)).toBe(true);
    expect(contradictsWinner("Sam is not guilty.", "both_guilty", EDDIE_SAM)).toBe(true);
  });
});

describe("the written opinion is checked too", () => {
  it.each(WINNERS)("winner %s: a holding that contradicts is replaced by a plain correct one", (winner) => {
    const holding = winner === "defendant" ? "Sam is guilty of fridge theft." : "Sam is not guilty, as the fridge was shared.";
    const v = finalizeVerdict({ ...base(), winner, holding }, EDDIE_SAM);
    expect(v.holding).toBe(fallbackHolding(winner));
    expect(contradictsWinner(v.holding, winner, EDDIE_SAM)).toBe(false);
  });

  it("drops only the conclusion's contradicting sentences and keeps the rest in order", () => {
    const conclusion = "Shared fridges carry shared duties. Sam is not guilty. Labels govern ownership.";
    const v = finalizeVerdict({ ...base(), winner: "plaintiff", conclusion }, EDDIE_SAM);
    expect(v.conclusion).toBe("Shared fridges carry shared duties. Labels govern ownership.");
  });

  it("a conclusion that contradicts in every sentence falls back to the plain holding", () => {
    expect(consistentSentences("Sam is not guilty. Sam is innocent.", "plaintiff", EDDIE_SAM, "X")).toBe("X");
  });

  it("keeps a consistent holding and conclusion as written", () => {
    const raw = { ...base(), winner: "plaintiff" as const, holding: "Eddie wins because the label was clear.", conclusion: "Labels govern. Sam is guilty." };
    const v = finalizeVerdict(raw, EDDIE_SAM);
    expect(v.holding).toBe(raw.holding);
    expect(v.conclusion).toBe(raw.conclusion);
  });

  it("the fallback holdings agree with their winner and say no guilt word", () => {
    for (const w of WINNERS) {
      expect(contradictsWinner(fallbackHolding(w), w)).toBe(false);
      expect(fallbackHolding(w)).not.toMatch(/guilty|innocent/i);
    }
  });

  it("the mock judge's opinions never contradict their winner, with or without names", () => {
    for (const winner of WINNERS) {
      const v = finalizeVerdict({ ...base(), winner }, EDDIE_SAM);
      for (const t of [v.headline, v.holding, v.conclusion, ...v.monologue]) expect(contradictsWinner(t, winner, EDDIE_SAM)).toBe(false);
    }
  });
});

describe("heuristic limits (pinned so they are known, not fixed)", () => {
  it("miss: a contradiction without guilt words is not caught", () => {
    expect(contradictsWinner("Eddie Loses the Dumpling Case", "plaintiff", EDDIE_SAM)).toBe(false);
    expect(contradictsWinner("Court Sides With Sam", "plaintiff", EDDIE_SAM)).toBe(false);
    expect(contradictsWinner("Guilt-Free Snacking Upheld", "plaintiff", EDDIE_SAM)).toBe(false);
  });

  it("miss: a phrase attributed by pronoun or by a word that is not a name or role is read as unattributed or not at all", () => {
    expect(contradictsWinner("He is hardly guilty.", "defendant", EDDIE_SAM)).toBe(true); // flagged: 'hardly' is not a negation here
    expect(contradictsWinner("He wouldn't be guilty.", "plaintiff", EDDIE_SAM)).toBe(false); // missed: 'be' is not a filler word
  });

  it("false alarm: a clause naming both parties counts even when the phrase is about the winner", () => {
    expect(contradictsWinner("Unlike Sam, Eddie is not guilty of anything.", "plaintiff", EDDIE_SAM)).toBe(true);
  });

  it("false alarm: fault words about things, not people, count", () => {
    expect(contradictsWinner("The fridge is to blame.", "defendant", EDDIE_SAM)).toBe(true);
  });

  it("not checked: the order, sentence, dissent and argument summaries (a dissent disagrees by design)", () => {
    const v = finalizeVerdict({ ...base(), winner: "plaintiff", order: "Sam, though not guilty, shall buy dumplings.", dissent: "I would find Sam not guilty." }, EDDIE_SAM);
    expect(v.order).toContain("not guilty");
    expect(v.dissent).toContain("not guilty");
  });
});
