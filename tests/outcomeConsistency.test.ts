import { describe, expect, it } from "vitest";
import { consistentSentences, contradictsWinner, partySpans, sentences, fallbackConclusion, fallbackHeadline, fallbackHolding, fallbackLine, outcomeSentence, revealText } from "@/lib/outcome";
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
    const v = finalizeVerdict({ ...base(), winner: "both_guilty", headline: "Nobody Acquitted Today", monologue: ["The fridge has seen things."] });
    expect(v.headline).toBe(fallbackHeadline("both_guilty"));
    expect(v.monologue).toEqual(["The fridge has seen things."]);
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

const AB = { plaintiff: "Alice", defendant: "Bob" };

describe("names are found as ranges, so nothing people write can collide with them", () => {
  it.each([
    "Alice is guilty of leaving 2 plates.",
    "Alice is guilty of leaving 1 plate and 3 cups.",
    "Alice is guilty of leaving ② plates.",
    "Alice is guilty of leaving ①②③ plates.",
    "Alice is guilty of leaving  plates.",
    "Alice is guilty of leaving  plates.",
  ])("defendant wins: %j stays about the plaintiff alone", (text) => {
    expect(contradictsWinner(text, "defendant", AB)).toBe(false);
  });

  it.each([
    "Bob is guilty of leaving ② plates.",
    "Bob is guilty of leaving  plates.",
    " Bob is guilty.",
  ])("defendant wins: %j is still about the defendant", (text) => {
    expect(contradictsWinner(text, "defendant", AB)).toBe(true);
  });

  it("names made of digits, circled digits or private-use characters still mask and attribute", () => {
    const circled = { plaintiff: "Al ①", defendant: "Bo ②" };
    expect(contradictsWinner("Al ① is guilty of snacking.", "defendant", circled)).toBe(false);
    expect(contradictsWinner("Bo ② is guilty of snacking.", "defendant", circled)).toBe(true);
    const privateUse = { plaintiff: "Al", defendant: "Bo" };
    expect(contradictsWinner("Al is guilty of snacking.", "defendant", privateUse)).toBe(false);
    expect(contradictsWinner("Bo is guilty of snacking.", "defendant", privateUse)).toBe(true);
    const numeric = { plaintiff: "2", defendant: "3" };
    expect(contradictsWinner("2 is guilty of leaving 3 plates.", "defendant", numeric)).toBe(true); // names both: not attributed
    expect(contradictsWinner("2 is guilty of snacking.", "defendant", numeric)).toBe(false);
    expect(contradictsWinner("3 is guilty of snacking.", "defendant", numeric)).toBe(true);
  });
});

const PUA = "";

describe("no character is removed or inserted, so names and words keep their identity", () => {
  it("names that differ only by a private-use character stay two different parties", () => {
    const parties = { plaintiff: "Alice", defendant: `Al${PUA}ice` };
    expect(partySpans(`Alice and Al${PUA}ice`, parties).map((s) => s.role)).toEqual(["P", "D"]);
    expect(contradictsWinner("Alice is guilty of snacking.", "defendant", parties)).toBe(false);
    expect(contradictsWinner(`Al${PUA}ice is guilty of snacking.`, "defendant", parties)).toBe(true);
    // Not read as one shared name (which would make every clause unattributed).
    expect(partySpans("Alice", parties)).toEqual([{ start: 0, end: 5, role: "P" }]);
  });

  it("a private-use character inside a word does not make a guilt word appear", () => {
    expect(contradictsWinner(`Bob is gui${PUA}lty of nothing.`, "defendant", AB)).toBe(false);
    expect(contradictsWinner(`Bob is not gui${PUA}lty.`, "plaintiff", AB)).toBe(false);
    expect(contradictsWinner(`Bob is inno${PUA}cent.`, "plaintiff", AB)).toBe(false);
    expect(contradictsWinner(`Bob is ${PUA}guilty${PUA}.`, "defendant", AB)).toBe(true); // a whole word next to one is still read
  });

  it("blanking a name never joins the words on either side into a verdict", () => {
    // Read exactly as if the name were an ordinary neutral word.
    const cases: [string, "plaintiff" | "defendant" | "both_guilty"][] = [
      ["The court does not Alice guilty find.", "plaintiff"],
      ["It is not, Alice, guilty.", "plaintiff"],
      ["Never Alice guilty.", "plaintiff"],
      ["Bob is inno Alice cent.", "plaintiff"],
      ["Bob is gui Alice lty.", "defendant"],
      ["Bob is to Alice blame.", "defendant"],
      ["Bob is at Alice fault.", "defendant"],
      ["Bob is not Alice at fault.", "plaintiff"],
    ];
    for (const [text, winner] of cases) {
      expect(contradictsWinner(text, winner, AB), text).toBe(contradictsWinner(text.replace("Alice", "Zed"), winner, { plaintiff: "Pat", defendant: "Bob" }));
      expect(contradictsWinner(text, winner, AB), text).toBe(false);
    }
  });

  it("a name that is a filler word, a negation or a guilt word is read as a name where it is the subject", () => {
    // "not Actually guilty" reaches past the name, so "Actually" is read as the word there.
    expect(contradictsWinner("Bob is not Actually guilty.", "plaintiff", { plaintiff: "Actually", defendant: "Bob" })).toBe(true);
    expect(contradictsWinner("Actually is not guilty.", "plaintiff", { plaintiff: "Actually", defendant: "Bob" })).toBe(false);
    expect(contradictsWinner("Never is guilty of snacking.", "defendant", { plaintiff: "Never", defendant: "Bob" })).toBe(false);
    expect(contradictsWinner("Guilty Gus wins.", "defendant", { plaintiff: "Ann", defendant: "Guilty Gus" })).toBe(false);
  });

  it("ranges are offsets into the original text, and overlapping names resolve longest first, then earliest", () => {
    const text = "Ann Lee met Ann. Lee Ann Lee left.";
    const spans = partySpans(text, { plaintiff: "Ann", defendant: "Ann Lee" });
    expect(spans.map((s) => [text.slice(s.start, s.end), s.role])).toEqual([
      ["Ann Lee", "D"], ["Ann", "P"], ["Ann Lee", "D"],
    ]);
    const tie = "Lee Ann Lee";
    expect(partySpans(tie, { plaintiff: "Lee Ann", defendant: "Ann Lee" }).map((s) => [tie.slice(s.start, s.end), s.role])).toEqual([["Lee Ann", "P"]]);
    // A role noun longer than an overlapping name wins.
    const role = "the Plaintiff is guilty";
    expect(partySpans(role, { plaintiff: "Ann", defendant: "Plaintiff" }).map((s) => [role.slice(s.start, s.end), s.role])).toEqual([["the Plaintiff", "P"]]);
    // Offsets stay right after astral characters and private-use characters earlier in the text.
    const astral = `😀${PUA}② Bob, Alice.`;
    expect(partySpans(astral, AB).map((s) => astral.slice(s.start, s.end))).toEqual(["Bob", "Alice"]);
  });

  it("one range both names match (different spelling, same match) belongs to neither party", () => {
    // "ſ" (long s) is case-folded to "s" by the matcher but not by toLowerCase.
    const parties = { plaintiff: "ſam", defendant: "Sam" };
    expect(partySpans("Sam ate it.", parties)).toEqual([{ start: 0, end: 3, role: "X" }]);
    expect(contradictsWinner("Sam is guilty.", "defendant", parties)).toBe(true);
  });

  it("names containing sentence or clause punctuation do not split", () => {
    const parties = { plaintiff: "Yahoo! Inc.", defendant: "Bob; Jr" };
    expect(sentences("Yahoo! Inc. is not guilty. Bob; Jr is guilty.", parties)).toEqual(["Yahoo! Inc. is not guilty.", "Bob; Jr is guilty."]);
    expect(contradictsWinner("Yahoo! Inc. Is not guilty.", "plaintiff", parties)).toBe(false);
    expect(contradictsWinner("Bob; Jr is not guilty.", "plaintiff", parties)).toBe(true);
  });

  it("every sentence and every kept sentence is the original text, character for character", () => {
    const text = `Al${PUA}ice ① said “no.”  Bob, at 2 a.m., is not guilty.\nAlice is not guilty of 2.5 snacks. 😀 Done.`;
    const parties = { plaintiff: "Alice", defendant: "Bob" };
    const parts = sentences(text, parties);
    let at = 0;
    for (const part of parts) {
      const i = text.indexOf(part, at);
      expect(i, part).toBeGreaterThanOrEqual(at);
      expect(text.slice(at, i).trim()).toBe("");
      at = i + part.length;
    }
    expect(text.slice(at).trim()).toBe("");
    expect(consistentSentences(text, "plaintiff", parties, "F")).toBe(`Al${PUA}ice ① said “no.” Alice is not guilty of 2.5 snacks. 😀 Done.`);
  });
});

type W = "plaintiff" | "defendant" | "both_guilty";

describe("a party named with an outcome word: each use is read as the party or as the word", () => {
  // [plaintiff, defendant, text, winner, contradicts]
  const rows: [string, string, string, W, boolean][] = [
    // The word as the outcome predicate about the other party.
    ["Innocent", "Bob", "Bob is innocent.", "plaintiff", true],
    ["Innocent", "Bob", "Bob is innocent.", "defendant", false],
    ["Innocent", "Bob", "Bob Found Innocent", "plaintiff", true],
    ["Not", "Bob", "Bob is not guilty.", "plaintiff", true],
    ["Not", "Bob", "Bob is not guilty.", "defendant", false],
    ["Never", "Bob", "Bob is never guilty.", "plaintiff", true],
    // No verb before it: only the phrase reaching past the name shows it is the word.
    ["Not", "Bob", "Bob, not guilty.", "plaintiff", true],
    ["Not", "Bob", "Not Guilty: Bob", "plaintiff", true],
    ["Never", "Bob", "Bob? Never guilty.", "plaintiff", true],
    ["Never", "Bob", "Bob was never guilty.", "defendant", false],
    ["Alice", "Guilty", "Alice says Guilty is guilty.", "defendant", true],
    ["Alice", "Guilty", "Guilty is guilty.", "plaintiff", false],
    // The word as the party, as subject or object.
    ["Innocent", "Bob", "Innocent is not guilty of snacking.", "plaintiff", false],
    ["Innocent", "Bob", "Innocent is guilty of nagging.", "defendant", false],
    ["Innocent", "Bob", "Innocent wins the fridge.", "plaintiff", false],
    ["Innocent", "Bob", "Bob owes Innocent a cake.", "plaintiff", false],
    ["Not", "Bob", "Not is not guilty.", "plaintiff", false],
    ["Not", "Bob", "Not is guilty of nagging.", "defendant", false],
    ["Never", "Bob", "Never is guilty of nagging.", "defendant", false],
    ["Never", "Bob", "Bob owes Never a cake.", "defendant", false],
    ["Bob", "Innocent", "Innocent is guilty.", "plaintiff", false],
    ["Bob", "Innocent", "Innocent is not guilty.", "defendant", false],
    // Both uses in one sentence.
    ["Innocent", "Bob", "Innocent is right: Bob is innocent.", "plaintiff", true],
    ["Innocent", "Bob", "Innocent is not guilty; Bob is guilty.", "plaintiff", false],
    ["Bob", "Innocent", "Innocent is innocent.", "plaintiff", true],
    ["Bob", "Innocent", "Innocent is innocent.", "defendant", false],
    ["Not", "Bob", "Not says Bob is not guilty.", "plaintiff", true],
    ["Bob", "Not", "Not is not guilty.", "plaintiff", true],
    ["Bob", "Not", "Not is not guilty.", "defendant", false],
  ];
  it.each(rows)("plaintiff %s, defendant %s: %j with %s winning -> %s", (plaintiff, defendant, text, winner, contradicts) => {
    expect(contradictsWinner(text, winner, { plaintiff, defendant })).toBe(contradicts);
  });

  it("names that only contain an outcome word are still always the party", () => {
    const parties = { plaintiff: "Innocent Smith", defendant: "Bob" };
    expect(contradictsWinner("Bob is Innocent Smith's friend and is guilty.", "plaintiff", parties)).toBe(false);
    expect(contradictsWinner("Innocent Smith Wins", "plaintiff", parties)).toBe(false);
  });
});

describe("a party named inside a bracketed citation is cited, not described", () => {
  it.each([
    // [text, winner, contradicts]
    ["Alice is not guilty (see e.g. Bob). Bob is guilty.", "plaintiff", false], // regression vs the first prototype
    ["Alice is not guilty (see Bob). Bob is guilty.", "plaintiff", false],
    ["Alice is not guilty (cf. Bob's receipt).", "plaintiff", false],
    ["Alice is not guilty [see also Bob's notes].", "plaintiff", false],
    ["Alice is guilty of nagging (see Bob).", "defendant", false],
    // Converse: everything else still counts.
    ["Bob is not guilty (see Alice).", "plaintiff", true],
    ["Bob is guilty (see Alice).", "defendant", true],
    ["Alice (and Bob) are not guilty.", "plaintiff", true],
    ["Alice and others (e.g. Bob) are not guilty.", "plaintiff", true],
    ["Alice, like Bob, is not guilty.", "plaintiff", true],
    ["Alice is not guilty (see Bob, who is not guilty).", "plaintiff", true],
    ["Alice is guilty of nagging (see Bob, who is guilty).", "defendant", true],
    ["Alice is not guilty (see Bob) and Bob is not guilty either.", "plaintiff", true],
    ["Alice is not guilty (seeing Bob).", "plaintiff", true], // "seeing" is not a citation
    ["Alice is not guilty (Bob, see above).", "plaintiff", true], // must start with the signal
    // A pronoun outside may mean the party the citation names, as on 2c30b38 (review of de7bc7b).
    ["Alice is not guilty (see Bob) and he is innocent.", "plaintiff", true],
    ["Alice is not guilty (see the defendant) and he is innocent.", "plaintiff", true],
    ["Alice is guilty of nagging (see Bob) and he is guilty too.", "defendant", true],
    // Citing only the plaintiff names no one else.
    ["Alice is not guilty (see Alice's notes) and he is innocent.", "plaintiff", false],
  ] as const)("%j with %s winning -> %s", (text, winner, contradicts) => {
    expect(contradictsWinner(text, winner, AB)).toBe(contradicts);
  });

  it("blanking a citation never joins the words either side into a verdict", () => {
    for (const t of ["Bob is not (see Alice) guilty.", "Bob is (see Alice) not guilty."]) {
      expect(contradictsWinner(t, "plaintiff", AB), t).toBe(contradictsWinner(t.replace(/\(see Alice\)/, "Zed"), "plaintiff", AB));
    }
    expect(contradictsWinner("Bob is (see Alice) not guilty.", "plaintiff", AB)).toBe(true);
  });

  it("the written opinion keeps the cited sentence exactly and drops a contradicting one", () => {
    const text = "Alice is not guilty (see e.g. Bob). Bob is not guilty. Pay up.";
    expect(consistentSentences(text, "plaintiff", AB, "F")).toBe("Alice is not guilty (see e.g. Bob). Pay up.");
  });
});

describe("a guilt phrase after a possible sentence end is not covered by the plaintiff's exemption when it may be about someone else", () => {
  it.each([
    // [text, winner, contradicts]: after a place where a sentence might end, the phrase refers to someone unnamed.
    ["Alice brought plates, cups, etc. Today he is not guilty.", "plaintiff", true],
    ["Alice left at 2 a.m. Tonight the court finds him not guilty.", "plaintiff", true],
    ["Alice left at 2 a.m. 2 hours later he was found not guilty.", "plaintiff", true],
    ["Alice left at 2 a.m. (He is innocent.)", "plaintiff", true],
    ['Alice left at 2 a.m. "He is innocent," said the judge.', "plaintiff", true],
    ['Alice said "no." he is not guilty.', "plaintiff", true],
    ["Alice wins (really.) he is innocent.", "plaintiff", true],
    ["Alice waited... he is not guilty.", "plaintiff", true],
    ["Alice wins.He is not guilty.", "plaintiff", true],
    ["Alice wins.he is not guilty.", "plaintiff", true],
    ["Alice called Dr. He is not guilty.", "plaintiff", true],
    ["Alice, e.g. He is not guilty.", "plaintiff", true],
    ["Alice is right, i.e. the man is not guilty.", "plaintiff", true],
    ['Alice said "no." he is guilty.', "defendant", true],
    ["Alice wins.He is guilty.", "defendant", true],
    ["Alice left at 2 a.m. Today he is guilty.", "defendant", true],
    // Converse: still attached to the plaintiff, so still consistent.
    ["Alice is not guilty.Bob is guilty.", "plaintiff", false],
    ["Alice said she is not guilty.", "plaintiff", false],
    ["Dr. Alice said she is not guilty.", "plaintiff", false],
    ["Alice, at 2 a.m., is not guilty.", "plaintiff", false],
    ["Alice at 2 a.m. is not guilty.", "plaintiff", false],
    ["Alice left at 2 a.m. and is not guilty.", "plaintiff", false],
    ["Alice left at 2 a.m. Tuesday and is not guilty.", "plaintiff", false],
    ["Alice, e.g. at home, is not guilty.", "plaintiff", false],
    ["Alice is approx. not guilty.", "plaintiff", false],
    ["Alice left at 2 a.m. Today Alice is not guilty.", "plaintiff", false],
    ["Alice wins (really.) Alice is not guilty.", "plaintiff", false],
    ["Alice waited... and is not guilty.", "plaintiff", false],
    ["Alice ate 2.5 cakes and is not guilty.", "plaintiff", false],
    ["Alice is guilty of nagging at 2 a.m. and that is all.", "defendant", false],
    ["Alice, e.g. at home, is guilty of nagging.", "defendant", false],
    ["Alice is guilty.Bob is not guilty.", "defendant", false],
    // A capitalised word after a hidden boundary, with no name or pronoun: the verdict is about no one named.
    ["Alice called Dr. Not guilty, said the court.", "plaintiff", true],
    ["Alice left at 2 a.m. Tuesday, not guilty of anything.", "plaintiff", false],
    // Both ellipsis forms: three full stops are a possible end, the single character is not (as on 2c30b38).
    ["Alice waited\u2026 she is not guilty.", "plaintiff", false],
    ["Alice waited\u2026 and is not guilty.", "plaintiff", false],
    ["Alice waited... and she is not guilty.", "plaintiff", true],
    // Straight after three full stops the phrase has no subject, as after one ("Alice waited. not guilty.").
    ["Alice waited... not guilty.", "plaintiff", true],
    ["Alice waited...not guilty.", "plaintiff", true],
    ["Alice waited. not guilty.", "plaintiff", true],
    ["Alice nagged... guilty.", "defendant", true],
    // The same after ? or ! (flagged on 2c30b38; missed on de7bc7b and 165d4ae).
    ["Alice waited?... not guilty.", "plaintiff", true],
    ["Alice waited!... not guilty.", "plaintiff", true],
    ["Alice waited?!...not guilty.", "plaintiff", true],
    ["Alice nagged!... guilty.", "defendant", true],
    // Converse: a subject or a name in between still decides.
    ["Alice waited?... and is not guilty.", "plaintiff", false],
    ["Alice waited?... Alice is not guilty.", "plaintiff", false],
    ["Alice is not guilty?... really.", "plaintiff", false],
    ["Alice wins!... Bob is guilty.", "plaintiff", false],
    // An aside in brackets inside Alice's own clause leaves the phrase hers (the reviewed case that tells 3cad0b5 from mutant N3).
    ["Alice is (thankfully!) not guilty.", "plaintiff", false],
    ["Alice waited?... he is not guilty.", "plaintiff", true],
    // Converse: words between keep it attached; other abbreviation dots are not an ellipsis.
    ["Alice is innocent, i.e. not guilty.", "plaintiff", false],
    ["Alice left at 2 a.m. not guilty.", "plaintiff", false],
  ] as const)("%j with %s winning -> %s", (text, winner, contradicts) => {
    expect(contradictsWinner(text, winner, AB)).toBe(contradicts);
  });

  it("the written opinion drops a subjectless sentence after ?... whole, leaving no fragment", () => {
    expect(consistentSentences("Alice waited?... not guilty. Pay up.", "plaintiff", AB, "F")).toBe("Pay up.");
    expect(consistentSentences("Alice waited?... and is not guilty. Pay up.", "plaintiff", AB, "F")).toBe("Alice waited?... and is not guilty. Pay up.");
  });

  it("the written opinion keeps valid sentences around these exactly", () => {
    expect(consistentSentences("Alice ate it. no one is guilty.", "plaintiff", AB, "F")).toBe("Alice ate it.");
    expect(consistentSentences("Alice wins.He is not guilty. Pay up.", "plaintiff", AB, "F")).toBe("Alice wins. Pay up.");
    const kept = "Alice is not guilty.Bob is guilty.";
    expect(consistentSentences(kept, "plaintiff", AB, "F")).toBe(kept);
  });
});

describe("a removed phrase leaves the words either side as they were (spaces, as on 2c30b38)", () => {
  it.each([
    // [text, winner, contradicts]: "innocent" is removed before guilt is read; what is left is still a guilty pleasure.
    ["Dumplings are Bob's guilty innocent pleasure.", "defendant", false],
    ["Dumplings are Bob's guilty pleasure.", "defendant", false],
    // Converse: the removed phrase itself still counts, and a plain guilty still reads as guilty.
    ["Dumplings are Bob's guilty innocent pleasure.", "plaintiff", true],
    ["Bob is guilty, not innocent.", "defendant", true],
    ["Bob is not guilty pleasure-wise but guilty.", "defendant", true],
  ] as const)("%j with %s winning -> %s", (text, winner, contradicts) => {
    expect(contradictsWinner(text, winner, AB)).toBe(contradicts);
  });

  it("the written opinion keeps such a sentence exactly", () => {
    const text = "Dumplings are Bob's guilty innocent pleasure. Pay up.";
    expect(consistentSentences(text, "defendant", AB, "F")).toBe(text);
  });
});

describe("mixed clauses: a consistent clause never hides a contradicting one", () => {
  it.each([
    "Alice is not guilty, and Bob is not guilty either.",
    "Alice is not guilty; Bob is not guilty.",
    "Alice is not guilty while Bob is innocent.",
    "Alice is not guilty: Bob is innocent.",
    "Alice is not guilty — Bob is not guilty.",
    "Alice is not guilty but Bob walks free.",
    "Alice, not guilty. bob, not guilty.",
    "Alice is not guilty of snacking at 2 a.m. and neither is Bob, who is not guilty.",
  ])("plaintiff wins: %j contradicts", (text) => {
    expect(contradictsWinner(text, "plaintiff", AB)).toBe(true);
  });

  it.each([
    "Alice is guilty of nagging, and Bob is guilty too.",
    "Alice is guilty of nagging; Bob is guilty.",
    "Alice is blameless whereas Bob is at fault.",
  ])("defendant wins: %j contradicts", (text) => {
    expect(contradictsWinner(text, "defendant", AB)).toBe(true);
  });

  it.each([
    "Alice is not guilty of nagging; Bob is guilty.",
    "Alice is not guilty — Bob is to blame.",
    "Alice is not guilty of snacking. Then Bob is guilty.",
  ])("plaintiff wins: %j is consistent", (text) => {
    expect(contradictsWinner(text, "plaintiff", AB)).toBe(false);
  });

  it.each([
    "Alice is not guilty of snacking at 2 a.m. Bob is guilty.",
    "Alice is not guilty of snacking at 9 p.m. Bob is to blame.",
    "Alice is not guilty of crumbs, napkins, etc. Bob is guilty.",
    "Alice is not guilty of snacking at 2 a.m.; Bob is guilty.",
  ])("plaintiff wins: a sentence that ends in an abbreviation is its own sentence: %j is consistent", (text) => {
    expect(contradictsWinner(text, "plaintiff", AB)).toBe(false);
  });

  it.each([
    "Alice snacked at 2 a.m. Bob is not guilty.",
    "Alice snacked at 9 p.m. Bob is innocent.",
    "Alice is not guilty of snacking at 2 a.m. Bob is not guilty either.",
    "Alice brought crumbs, napkins, etc. Bob walks free.",
  ])("plaintiff wins: after an abbreviation that ends a sentence, %j still contradicts", (text) => {
    expect(contradictsWinner(text, "plaintiff", AB)).toBe(true);
  });

  it("a mixed sentence in the conclusion is dropped whole, and its neighbours are kept exactly", () => {
    const text = "Alice is not guilty of nagging; Bob is not guilty. Bob owes Alice a cake.";
    expect(consistentSentences(text, "plaintiff", AB, "F")).toBe("Bob owes Alice a cake.");
    expect(consistentSentences("Alice is not guilty, and Bob is not guilty either.", "plaintiff", AB, "F")).toBe("F");
  });
});

describe("abbreviations, times and decimals do not split a sentence", () => {
  it.each([
    "Alice, at 2 a.m., is not guilty of snacking.",
    "Alice, at 9 p.m., is not guilty of snacking.",
    "Alice, at 2:30, is not guilty of snacking.",
    "Dr. Alice is not guilty of snacking.",
    "Mr. Alice is not guilty of snacking.",
    "Alice is not guilty of, e.g., hoarding.",
    "Alice is not guilty of, i.e., nothing at all.",
    "Alice is not guilty of eating 2.5 dumplings.",
    "Alice vs. the fridge: Alice is not guilty.",
    "Alice is not guilty of crumbs, napkins, etc. in the fridge.",
  ])("plaintiff wins: %j stays about the plaintiff alone", (text) => {
    expect(contradictsWinner(text, "plaintiff", AB)).toBe(false);
  });

  it.each([
    "Bob, at 2 a.m., is not guilty of snacking.",
    "Alice is fine. Bob is not guilty.",
    "Alice came home at 2 a.m. Bob is not guilty.",
    "Dr. Bob is not guilty.",
    "Bob, at 2:30, is not guilty.",
  ])("plaintiff wins: %j still contradicts", (text) => {
    expect(contradictsWinner(text, "plaintiff", AB)).toBe(true);
  });

  it.each([
    ["Bob, at 2 a.m. Eastern, is not guilty.", true],
    ["Bob, at 2 a.m. Tuesday, is not guilty.", true],
    ["Bob, at 2 a.m. EST, is not guilty.", true],
    ["Bob, at 9 p.m. on Friday, is not guilty.", true],
    ["Bob at 2 a.m. is not guilty.", true],
    ["Bob ate at 2 a.m., 3 a.m. and 4 a.m. and is not guilty.", true],
    ["Alice, at 2 a.m. Eastern, is not guilty.", false],
    ["Alice, at 2 a.m. Tuesday, is not guilty.", false],
    ["Alice at 2 a.m. is not guilty, and Bob is not guilty either.", true],
    ["Alice at 2 a.m. is not guilty; Bob is guilty.", false],
  ])("plaintiff wins: a time inside a sentence keeps it whole: %j -> %s", (text, contradicts) => {
    expect(contradictsWinner(text, "plaintiff", AB)).toBe(contradicts);
  });

  it("text is only ever cut at certain sentence ends; a.m., p.m. and etc. are never cut points", () => {
    expect(sentences("Bob left at 2 a.m. Alice stayed.")).toEqual(["Bob left at 2 a.m. Alice stayed."]);
    expect(sentences("Bob left at 2 a.m. Eastern. Alice stayed.")).toEqual(["Bob left at 2 a.m. Eastern.", "Alice stayed."]);
    // A closing quote or bracket after a.m. is not a cut point either: `At "2 a.m." Bob was not guilty.` has the
    // same shape and is one sentence, so cutting could leave `At "2 a.m."` behind. It is read as a boundary (below).
    expect(sentences('Bob said "at 2 a.m." Alice stayed.')).toEqual(['Bob said "at 2 a.m." Alice stayed.']);
    expect(sentences('At "2 a.m." Bob was not guilty.')).toEqual(['At "2 a.m." Bob was not guilty.']);
    expect(sentences("At (2 a.m.) Bob was not guilty.")).toEqual(["At (2 a.m.) Bob was not guilty."]);
    // A closing quote or bracket after an ordinary full stop still ends a sentence.
    expect(sentences('Bob said "no." Alice stayed.')).toEqual(['Bob said "no."', "Alice stayed."]);
    expect(sentences("Bob left (finally.) Alice stayed.")).toEqual(["Bob left (finally.)", "Alice stayed."]);
    expect(sentences("Ask Dr. Alice, e.g. Prof. Bob, vs. St. Ann.")).toEqual(["Ask Dr. Alice, e.g. Prof. Bob, vs. St. Ann."]);
    expect(sentences("Pay No. 5 first. Then go.")).toEqual(["Pay No. 5 first.", "Then go."]);
  });

  it.each([
    // [text, contradicts when the plaintiff wins]: the end of a.m. is read as a sentence end only before a new capitalised word
    ["Alice is not guilty of snacking at 2 a.m. bob is guilty.", false], // a party's name counts as capitalised
    ["Alice snacked at 2 a.m. bob is not guilty.", true],
    ["Alice at 2 a.m. the next day is not guilty.", false],
    ["Alice left at 2 a.m. and Bob is not guilty.", true],
    ["Alice left at 2 a.m. Tuesday; Bob is guilty.", false],
    ["At 2 a.m. Bob was not guilty.", true],
    ["At 2 a.m. bob was not guilty.", true],
    ["At 2 a.m. Alice was not guilty.", false],
    ["At 2 a.m. Alice was not guilty, and Bob was not guilty either.", true],
    ["Alice is not guilty. bob is guilty.", false],
    ["Alice is fine. bob is not guilty.", true],
    ["Bob et al. were not guilty.", true],
  ] as const)("plaintiff wins: %j -> %s", (text, contradicts) => {
    expect(contradictsWinner(text, "plaintiff", AB)).toBe(contradicts);
  });

  it.each([
    ['Alice said "at 2 a.m." Bob is not guilty.', true],
    ['Alice said "at 2 a.m." Bob is guilty.', false],
    ['At "2 a.m." Bob was not guilty.', true],
    ["At (2 a.m.) Bob was not guilty.", true],
    ['At "2 a.m." Alice was not guilty.', false],
    ["At (2 a.m.) Alice was not guilty.", false],
    ['Alice said "no." Bob is not guilty.', true],
    ['Alice is not guilty, she said "no." Bob is guilty.', false],
  ] as const)("plaintiff wins: after a closing quote or bracket, %j -> %s", (text, contradicts) => {
    expect(contradictsWinner(text, "plaintiff", AB)).toBe(contradicts);
  });

  it("removing a sentence after a quoted or bracketed time never leaves the time behind", () => {
    expect(consistentSentences('At "2 a.m." Bob was not guilty. Alice keeps the fridge.', "plaintiff", AB, "F")).toBe("Alice keeps the fridge.");
    expect(consistentSentences("At (2 a.m.) Bob was not guilty. Alice keeps the fridge.", "plaintiff", AB, "F")).toBe("Alice keeps the fridge.");
    expect(consistentSentences('At "2 a.m." Bob was not guilty.', "plaintiff", AB, "F")).toBe("F");
    // The quoted time and the contradiction are one cut, so both go; the sentence before is kept whole.
    expect(consistentSentences('Pay up. Alice said "at 2 a.m." Bob is not guilty.', "plaintiff", AB, "F")).toBe("Pay up.");
    // After an ordinary full stop the quoted sentence is its own, so it stays.
    expect(consistentSentences('Alice said "no." Bob is not guilty.', "plaintiff", AB, "F")).toBe('Alice said "no."');
    const kept = 'Alice said "at 2 a.m." Bob is guilty.';
    expect(consistentSentences(kept, "plaintiff", AB, "F")).toBe(kept);
  });

  it("the written opinion never keeps an orphan time fragment", () => {
    expect(consistentSentences("At 2 a.m. Bob was not guilty. Alice keeps the fridge.", "plaintiff", AB, "F")).toBe("Alice keeps the fridge.");
    expect(consistentSentences("At 2 a.m. bob was not guilty.", "plaintiff", AB, "F")).toBe("F");
    expect(consistentSentences("Alice snacked at 2 a.m. Bob is not guilty. Pay up.", "plaintiff", AB, "F")).toBe("Pay up.");
    const kept = "Alice is not guilty of snacking at 2 a.m. Bob is guilty.";
    expect(consistentSentences(kept, "plaintiff", AB, "F")).toBe(kept);
    for (const text of ["At 2 a.m. Bob was not guilty. Then Alice ate. At 9 p.m. Bob is innocent.", "Bob, at 2 a.m. Eastern, is not guilty. Alice won."]) {
      const out = consistentSentences(text, "plaintiff", AB, "F");
      expect(out, text).not.toMatch(/^At \d a\.m\.$|a\.m\.$|p\.m\.$/);
      expect(contradictsWinner(out, "plaintiff", AB), out).toBe(false);
    }
  });

  it("splits real sentence ends, including after quotes and brackets, and keeps abbreviations whole", () => {
    expect(sentences("Alice, at 2 a.m., left. Bob stayed.")).toEqual(["Alice, at 2 a.m., left.", "Bob stayed."]);
    // "(Really.)" is a whole sentence in brackets: a space and a capital follow it, so it ends there.
    expect(sentences('She said "no." Then Bob ate it! (Really.) Fine?')).toEqual(['She said "no."', "Then Bob ate it!", "(Really.)", "Fine?"]);
    expect(sentences("She said “no.” Then Bob left.")).toEqual(["She said “no.”", "Then Bob left."]);
    expect(sentences("He asked 'why?' Bob shrugged.")).toEqual(["He asked 'why?'", "Bob shrugged."]);
    expect(sentences("Truly?! [Sic.] Bob left.")).toEqual(["Truly?!", "[Sic.]", "Bob left."]);
    expect(sentences("It was late (2 a.m.). Bob left.")).toEqual(["It was late (2 a.m.).", "Bob left."]);
    expect(sentences("Dr. Bob, e.g. at 9 p.m., ate 2.5 dumplings.")).toEqual(["Dr. Bob, e.g. at 9 p.m., ate 2.5 dumplings."]);
  });

  it("a quote or bracket followed by a lower-case word does not end a sentence", () => {
    expect(sentences('She said "no." then Bob left.')).toEqual(['She said "no." then Bob left.']);
    expect(sentences("It was late (really.) and Bob left.")).toEqual(["It was late (really.) and Bob left."]);
  });

  it.each([
    'Alice said "no." Bob is not guilty.',
    "Alice left (at 2 a.m.). Bob is not guilty.",
    "Alice asked “why?” Bob is innocent.",
    "Alice is fine (really.) Bob is not guilty.",
  ])("plaintiff wins: a contradiction after a quoted or bracketed end is still caught: %j", (text) => {
    expect(contradictsWinner(text, "plaintiff", AB)).toBe(true);
  });

  it("a single full stop before a lower-case word is a cut point, except after an initial or a short abbreviation", () => {
    expect(sentences("Alice is fine. it is not over.")).toEqual(["Alice is fine.", "it is not over."]);
    expect(sentences("Alice is fine. bob is not guilty.", AB)).toEqual(["Alice is fine.", "bob is not guilty."]);
    expect(sentences("Bob et al. were not guilty.")).toEqual(["Bob et al. were not guilty."]);
    expect(sentences("Alice ate approx. two cakes, cf. the receipt.")).toEqual(["Alice ate approx. two cakes, cf. the receipt."]);
    expect(sentences("Ask J. smith first.")).toEqual(["Ask J. smith first."]);
    // An ellipsis, ? or ! before a lower-case word is read as a boundary but never cut at.
    expect(sentences("Bob is not guilty... it seems.")).toEqual(["Bob is not guilty... it seems."]);
    expect(sentences("Guilty? not at all.")).toEqual(["Guilty? not at all."]);
    expect(contradictsWinner("Alice is fine. bob is not guilty.", "plaintiff", AB)).toBe(true);
  });

  it("regression vs the first prototype: a valid sentence before a lower-case start is kept", () => {
    expect(consistentSentences("Alice ate. it was Bob who is not guilty. Pay up.", "plaintiff", AB, "F")).toBe("Alice ate. Pay up.");
    expect(consistentSentences("Alice is fine. it is not guilty.", "plaintiff", AB, "F")).toBe("Alice is fine.");
    expect(consistentSentences("Alice is fine. bob is not guilty.", "plaintiff", AB, "F")).toBe("Alice is fine.");
    expect(consistentSentences("Alice ate. it was Bob who is guilty. Pay up.", "plaintiff", AB, "F")).toBe("Alice ate. it was Bob who is guilty. Pay up.");
  });

  it("converse: where the stop is not a sentence end, the whole sentence goes and no fragment is left", () => {
    expect(consistentSentences("Bob et al. were not guilty. Pay up.", "plaintiff", AB, "F")).toBe("Pay up.");
    expect(consistentSentences("Ask J. smith, who says bob is not guilty. Pay up.", "plaintiff", AB, "F")).toBe("Pay up.");
    expect(consistentSentences("Bob is not guilty... it seems. Pay up.", "plaintiff", AB, "F")).toBe("Pay up.");
    expect(consistentSentences("Alice ate approx. two, so Bob is not guilty. Pay up.", "plaintiff", AB, "F")).toBe("Pay up.");
    expect(consistentSentences("Bob et al. were guilty. Pay up.", "plaintiff", AB, "F")).toBe("Bob et al. were guilty. Pay up.");
  });

  it("before a capital, a full stop after one letter or a short abbreviation is cut as before (as 2c30b38 does)", () => {
    expect(consistentSentences("Plan B. bob is not guilty. Pay up.", "plaintiff", AB, "F")).toBe("Plan B. Pay up.");
    expect(consistentSentences("Plan B. Bob is not guilty. Pay up.", "plaintiff", AB, "F")).toBe("Plan B. Pay up.");
    expect(consistentSentences("I got an A. Bob is not guilty. Pay up.", "plaintiff", AB, "F")).toBe("I got an A. Pay up.");
    expect(consistentSentences("I work at Acme Co. Bob is not guilty. Pay up.", "plaintiff", AB, "F")).toBe("I work at Acme Co. Pay up.");
    expect(contradictsWinner("Alice is not guilty at Acme Co. Bob is guilty.", "plaintiff", AB)).toBe(false);
    expect(contradictsWinner("Alice works at Acme Co. Bob is not guilty.", "plaintiff", AB)).toBe(true);
  });

  it.each([
    ["Alice ate. it was Bob who is not guilty.", true],
    ["Alice ate. it was Bob who is guilty.", false],
    ["Bob ate. alice is not guilty.", false],
    ["Bob et al. were not guilty.", true],
    ["Alice et al. were not guilty, and Bob too.", true],
  ] as const)("plaintiff wins: lower-case starts %j -> %s", (text, contradicts) => {
    expect(contradictsWinner(text, "plaintiff", AB)).toBe(contradicts);
  });

  it("the written opinion keeps an abbreviated sentence whole and drops only the contradicting one", () => {
    const conclusion = "Alice, at 2 a.m., is not guilty of snacking. Bob is not guilty. Dr. Alice may keep the fridge.";
    expect(consistentSentences(conclusion, "plaintiff", AB, "X")).toBe("Alice, at 2 a.m., is not guilty of snacking. Dr. Alice may keep the fridge.");
    const v = finalizeVerdict({ ...base(), winner: "plaintiff", conclusion: "Labels govern at 2 a.m. too. Sam is not guilty." }, EDDIE_SAM);
    expect(v.conclusion).toBe("Labels govern at 2 a.m. too.");
  });
});

describe("fully contradicted holding and conclusion", () => {
  it.each(WINNERS)("%s: the two fallbacks agree with the winner and do not repeat each other", (winner) => {
    expect(fallbackConclusion(winner)).not.toBe(fallbackHolding(winner));
    expect(contradictsWinner(fallbackConclusion(winner), winner, AB)).toBe(false);
    const contra = winner === "defendant" ? "Bob is guilty." : "Bob is not guilty.";
    const v = finalizeVerdict({ ...base(), winner, holding: contra, conclusion: contra }, AB);
    expect(v.holding).toBe(fallbackHolding(winner));
    expect(v.conclusion).toBe(fallbackConclusion(winner));
  });
});

describe("heuristic limits (pinned so they are known, not fixed)", () => {
  // Not desired behaviour. Most give the same wrong answer on 2c30b38; where 2c30b38 answers correctly, the title says so.
  // Known limitations of this check, written as the CORRECT expectation and skipped, so a future fix only removes
  // `.skip`. The title gives what happens today on this tree and on 2c30b38. Nothing asserts the wrong output.
  const KNOWN: { title: string; actual: () => unknown; expected: unknown }[] = [
    {
      title: '"Alice asked "why?" not guilty." (plaintiff wins): expected true, as with "why?... not guilty"; actual false here, on 165d4ae and on de7bc7b, true on 2c30b38 (only a space after ? or ! makes a lower-case phrase a new piece; also "no!" and "no." in quotes)',
      actual: () => contradictsWinner('Alice asked "why?" not guilty.', "plaintiff", AB),
      expected: true,
    },
    {
      title: '"Alice waited?not guilty." (plaintiff wins): expected true; actual false here, on 165d4ae and on de7bc7b, true on 2c30b38 (same cause: no space after ?)',
      actual: () => contradictsWinner("Alice waited?not guilty.", "plaintiff", AB),
      expected: true,
    },
    {
      title: '"Alice waited?.. not guilty." (plaintiff wins): expected true, as with "?..." and "?."; actual false here, true on 2c30b38 (two full stops after ? are not read as an ellipsis)',
      actual: () => contradictsWinner("Alice waited?.. not guilty.", "plaintiff", AB),
      expected: true,
    },
    {
      title: '"Alice waited?\u2026 not guilty." (plaintiff wins): expected true, as with "?..."; actual false here, true on 2c30b38 (the single ellipsis character is not a possible sentence end; see below)',
      actual: () => contradictsWinner("Alice waited?\u2026 not guilty.", "plaintiff", AB),
      expected: true,
    },
    {
      title: '"Alice is not guilty (see Bob) and she is innocent." (plaintiff wins): expected false if "she" is Alice; actual true here and on 2c30b38 (a pronoun is not matched to a person, so one beside a cited defendant is flagged)',
      actual: () => contradictsWinner("Alice is not guilty (see Bob) and she is innocent.", "plaintiff", AB),
      expected: false,
    },
    {
      title: '"Alice waited\u2026 not guilty." (plaintiff wins): expected true, as with "..."; actual false here and on 2c30b38 (the single ellipsis character is not a possible sentence end; see below)',
      actual: () => contradictsWinner("Alice waited\u2026 not guilty.", "plaintiff", AB),
      expected: true,
    },
    {
      title: '"Alice left at 2 a.m. Today she is not guilty." (plaintiff wins): expected false if "she" is Alice; actual true here and on 2c30b38 (ambiguous pronoun, flagged by the err-towards-yes policy)',
      actual: () => contradictsWinner("Alice left at 2 a.m. Today she is not guilty.", "plaintiff", AB),
      expected: false,
    },
    {
      title: '"Alice waited\u2026 he is not guilty." (plaintiff wins): expected true; actual false here and on 2c30b38 (the single ellipsis character is not a possible sentence end, because treating it as one would newly flag "Alice waited\u2026 she is not guilty.")',
      actual: () => contradictsWinner("Alice waited\u2026 he is not guilty.", "plaintiff", AB),
      expected: true,
    },
    {
      title: '"Ask J. Bob, who is not guilty. Pay up." kept text: expected "Pay up."; actual "Ask J. Pay up." here and on 2c30b38 (not cutting after an initial would drop "Plan B." from "Plan B. Bob is not guilty." instead)',
      actual: () => consistentSentences("Ask J. Bob, who is not guilty. Pay up.", "plaintiff", AB, "F"),
      expected: "Pay up.",
    },
    {
      title: '"Acme Co. Bob is not guilty. Pay up." kept text: expected "Pay up."; actual "Acme Co. Pay up." here and on 2c30b38 (same trade-off as "I work at Acme Co.")',
      actual: () => consistentSentences("Acme Co. Bob is not guilty. Pay up.", "plaintiff", AB, "F"),
      expected: "Pay up.",
    },
    {
      title: '"Alice says Bob is guilty." with defendant Dan (defendant wins): expected true; actual false here and on 2c30b38 (a non-party in a clause naming only the plaintiff)',
      actual: () => contradictsWinner("Alice says Bob is guilty.", "defendant", { plaintiff: "Alice", defendant: "Dan" }),
      expected: true,
    },
    {
      title: '"Alice says Bob is Guilty." with defendant "Guilty" (defendant wins): expected true; actual false here and on 2c30b38 (same non-party limit)',
      actual: () => contradictsWinner("Alice says Bob is Guilty.", "defendant", { plaintiff: "Alice", defendant: "Guilty" }),
      expected: true,
    },
    {
      title: '"Alice is not guilty, and Bob is guilty." (plaintiff wins): expected false; actual true here and on 2c30b38 (commas do not split clauses)',
      actual: () => contradictsWinner("Alice is not guilty, and Bob is guilty.", "plaintiff", AB),
      expected: false,
    },
    {
      title: '"Innocent is not guilty, and Bob is guilty." with plaintiff "Innocent" (plaintiff wins): expected false; actual true here and on 2c30b38 (same comma limit)',
      actual: () => contradictsWinner("Innocent is not guilty, and Bob is guilty.", "plaintiff", { plaintiff: "Innocent", defendant: "Bob" }),
      expected: false,
    },
    {
      title: '"Bob, by 2 a.m. Alice\'s guest, was not guilty." (plaintiff wins): expected true; actual false here and on 2c30b38 (a time before the plaintiff\'s name is read as a possible sentence end)',
      actual: () => contradictsWinner("Bob, by 2 a.m. Alice's guest, was not guilty.", "plaintiff", AB),
      expected: true,
    },
  ];
  for (const k of KNOWN) it.skip(`KNOWN LIMITATION: ${k.title}`, () => expect(k.actual()).toEqual(k.expected));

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
