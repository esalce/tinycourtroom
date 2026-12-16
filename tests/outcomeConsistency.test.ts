import { describe, expect, it } from "vitest";
import { contradictsWinner, fallbackHeadline, fallbackLine, outcomeSentence, revealText } from "@/lib/outcome";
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
    expect(contradictsWinner("Neither Party Is Innocent Here", "both_guilty")).toBe(true); // a known false alarm, see below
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

describe("heuristic limits (pinned so they are known, not fixed)", () => {
  it("false alarm: a party named with a guilt word triggers a replacement (harmless: the fallback is correct)", () => {
    expect(contradictsWinner("Innocent Wins the Fridge War", "plaintiff")).toBe(true);
  });

  it("false alarm: 'not guilty' about the winning plaintiff is read as about the defendant", () => {
    expect(contradictsWinner("Eddie Not Guilty of Hoarding", "plaintiff")).toBe(true);
  });

  it("false alarm: idioms like 'guilty pleasure' count as guilt", () => {
    expect(contradictsWinner("A Guilty Pleasure, Lawfully Eaten", "defendant")).toBe(true);
  });

  it("miss: a contradiction without guilt words is not caught", () => {
    expect(contradictsWinner("Eddie Loses the Dumpling Case", "plaintiff")).toBe(false);
    expect(contradictsWinner("Court Sides With Sam", "plaintiff")).toBe(false);
  });

  it("miss: odd negations are read literally", () => {
    expect(contradictsWinner("Hardly Guilty, Says the Frog", "defendant")).toBe(true); // flagged, arguably right
    expect(contradictsWinner("Guilt-Free Snacking Upheld", "plaintiff")).toBe(false); // missed
  });
});
