import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { describe, expect, it } from "vitest";
import {
  CaseInputSchema,
  EMPTY_DRAFT,
  LIMITS,
  FAVORS,
  ModelVerdictSchema,
  VERDICT_LIMITS,
  WEIGHTS,
  VerdictFormatError,
  VerdictSchema,
  clampText,
  finalizeVerdict,
  validateDraft,
  type FormDraft,
  type ModelVerdict,
  ATTRIBUTE_CLAIMS,
  NAMES_NOT_PRONOUNS,
} from "@/lib/schema";
import { toSpeech, SPEECH_LIMIT } from "@/lib/speech";
import { SAMPLE_CASES } from "@/lib/sampleCases";
import { JUDGE_IDS } from "@/lib/judges";
import { CODES, type Matrix } from "@/sprites/palette";
import * as chars from "@/sprites/characters";

const good: FormDraft = {
  dispute: "Who ate the last dumpling",
  plaintiffName: "Eddie",
  plaintiffArgument: "I paid for the dumplings and was saving the last one.",
  defendantName: "Sam",
  defendantArgument: "It sat unclaimed for forty minutes in a shared fridge.",
  judge: "biscuit",
};

const errorsFor = (d: Partial<FormDraft>) => {
  const r = validateDraft({ ...good, ...d });
  if (r.ok) throw new Error("expected validation to fail");
  return r.errors;
};

describe("validateDraft / CaseInputSchema", () => {
  it("accepts a good draft and nests it", () => {
    const r = validateDraft(good);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.input).toEqual({
        dispute: good.dispute,
        plaintiff: { name: "Eddie", argument: good.plaintiffArgument },
        defendant: { name: "Sam", argument: good.defendantArgument },
        judge: "biscuit",
      });
    }
  });

  it("trims every text field", () => {
    const r = validateDraft({
      ...good,
      dispute: "   Socks on the floor   ",
      plaintiffName: "  Eddie ",
      defendantArgument: "   " + good.defendantArgument + "   ",
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.input.dispute).toBe("Socks on the floor");
      expect(r.input.plaintiff.name).toBe("Eddie");
      expect(r.input.defendant.argument).toBe(good.defendantArgument);
    }
  });

  it("enforces dispute length 5-120 (after trimming)", () => {
    expect(validateDraft({ ...good, dispute: "a".repeat(LIMITS.dispute.min) }).ok).toBe(true);
    expect(validateDraft({ ...good, dispute: "a".repeat(LIMITS.dispute.max) }).ok).toBe(true);
    expect(errorsFor({ dispute: "abcd" }).dispute).toMatch(/at least 5/);
    expect(errorsFor({ dispute: "   abcd    " }).dispute).toMatch(/at least 5/);
    expect(errorsFor({ dispute: "a".repeat(121) }).dispute).toMatch(/under 120/);
    expect(LIMITS.dispute).toEqual({ min: 5, max: 120 });
  });

  it("enforces name length 1-24 and maps errors to flat fields", () => {
    expect(validateDraft({ ...good, plaintiffName: "A", defendantName: "b".repeat(24) }).ok).toBe(true);
    expect(errorsFor({ plaintiffName: "   " }).plaintiffName).toBe("The plaintiff needs a name.");
    expect(errorsFor({ defendantName: "" }).defendantName).toBe("The defendant needs a name.");
    expect(errorsFor({ plaintiffName: "x".repeat(25) }).plaintiffName).toMatch(/24 characters/);
    expect(errorsFor({ defendantName: "x".repeat(25) }).defendantName).toMatch(/defendant names/);
  });

  it("enforces argument length 10-400", () => {
    expect(validateDraft({ ...good, plaintiffArgument: "x".repeat(10), defendantArgument: "y".repeat(400) }).ok).toBe(
      true,
    );
    expect(errorsFor({ plaintiffArgument: "too short" }).plaintiffArgument).toMatch(/at least 10/);
    expect(errorsFor({ defendantArgument: "x".repeat(401) }).defendantArgument).toMatch(/under 400/);
    expect(errorsFor({ plaintiffArgument: "  short    " }).plaintiffArgument).toMatch(/^The plaintiff's side/);
  });

  it("reports one message per field, for every failing field", () => {
    const errs = validateDraft({ ...EMPTY_DRAFT });
    expect(errs.ok).toBe(false);
    if (!errs.ok) {
      expect(Object.keys(errs.errors).sort()).toEqual(
        ["defendantArgument", "defendantName", "dispute", "plaintiffArgument", "plaintiffName"].sort(),
      );
      for (const v of Object.values(errs.errors)) expect(typeof v).toBe("string");
    }
  });

  it("rejects an invalid judge", () => {
    expect(errorsFor({ judge: "rex" as FormDraft["judge"] }).judge).toBe("Pick a judge.");
    for (const j of JUDGE_IDS) expect(validateDraft({ ...good, judge: j }).ok).toBe(true);
  });

  it("CaseInputSchema rejects non-objects and wrong types", () => {
    expect(CaseInputSchema.safeParse(null).success).toBe(false);
    expect(CaseInputSchema.safeParse({ ...good }).success).toBe(false);
    expect(
      CaseInputSchema.safeParse({
        dispute: 12345,
        plaintiff: { name: "a", argument: "aaaaaaaaaaa" },
        defendant: { name: "b", argument: "bbbbbbbbbbb" },
        judge: "biscuit",
      }).success,
    ).toBe(false);
  });
});

const raw = (over: Partial<ModelVerdict> = {}): ModelVerdict => ({
  outOfJurisdiction: false,
  jurisdictionNote: "",
  question: "Whether Sam could eat the last dumpling Eddie paid for.",
  steelman: {
    plaintiff: "Eddie paid for the dumplings and was saving the last one.",
    defendant: "It sat unclaimed for forty minutes in a shared fridge.",
  },
  keyFacts: [
    { fact: 'Sam: "It sat unclaimed for forty minutes in a shared fridge."', favors: "defendant", why: "Forty minutes in a shared fridge is a long time to leave food unmarked." },
    { fact: 'Eddie: "I paid for the dumplings."', favors: "plaintiff", why: "Paying for it gives Eddie a real claim, but not a label." },
  ],
  considerations: [
    {
      point: "Who paid for the dumplings",
      analysis: "Eddie paid for them, which counts for a great deal.",
      favors: "plaintiff",
      weight: "decisive",
    },
    { point: "The forty minute gap", analysis: "Sam waited, but not long enough.", favors: "neither", weight: "minor" },
  ],
  decidingFactor: "Eddie paid, and payment implies a claim.",
  biasDisclosure: "I favor whoever shares snacks.",
  winner: "plaintiff",
  holding: "Eddie wins: he paid for the dumpling and meant to eat it.",
  monologue: ["Everyone spoke from the heart.", "And so, the Court finds..."],
  headline: "Court Sides With Eddie",
  findingsOfFact: ["Finding one.", "Finding two.", "Finding three."],
  conclusion: "The dumpling was spoken for.",
  citedPrecedent: "Crumb v. Lid (Tiny Ct. 1987)",
  order: "Sam shall buy dumplings.",
  sentence: "Sam shall make tea.",
  goingForward: "Ask before eating the last of anything.",
  dissent: "I would have shared. — a bunny",
  ...over,
});

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

describe("finalizeVerdict", () => {
  it("passes a normal verdict through", () => {
    const v = finalizeVerdict(raw());
    expect(v.headline).toBe("Court Sides With Eddie");
    expect(v.findingsOfFact).toHaveLength(3);
    expect(VerdictSchema.safeParse(v).success).toBe(true);
  });

  it("clamps the headline to 60 characters", () => {
    const v = finalizeVerdict(raw({ headline: words(40) }));
    expect(v.headline.length).toBeLessThanOrEqual(60);
    expect(v.headline.endsWith("…")).toBe(true);
  });

  it("throws VerdictFormatError with fewer than 3 findings", () => {
    expect(() => finalizeVerdict(raw({ findingsOfFact: ["a", "b"] }))).toThrow(VerdictFormatError);
    expect(() => finalizeVerdict(raw({ findingsOfFact: [] }))).toThrow(/got 0/);
    // Blank findings do not count
    expect(() => finalizeVerdict(raw({ findingsOfFact: ["a", "  ", "b"] }))).toThrow(VerdictFormatError);
  });

  it("keeps only the first 3 findings when given more", () => {
    const v = finalizeVerdict(raw({ findingsOfFact: ["1", "2", "3", "4", "5"] }));
    expect(v.findingsOfFact).toEqual(["1", "2", "3"]);
  });

  it("throws when a required text field is missing", () => {
    for (const key of ["headline", "conclusion", "order", "sentence"] as const) {
      expect(() => finalizeVerdict(raw({ [key]: "   " }))).toThrow(VerdictFormatError);
    }
  });

  it("strips a repeated 'IT IS HEREBY ORDERED that' prefix from the order", () => {
    expect(finalizeVerdict(raw({ order: "IT IS HEREBY ORDERED that Sam buys dumplings." })).order).toBe(
      "Sam buys dumplings.",
    );
    expect(finalizeVerdict(raw({ order: "  it is hereby ordered, that Sam naps." })).order).toBe("Sam naps.");
    expect(finalizeVerdict(raw({ order: "It is hereby ordered Sam naps." })).order).toBe("Sam naps.");
    expect(finalizeVerdict(raw({ order: "Sam shall nap." })).order).toBe("Sam shall nap.");
  });

  it("out of jurisdiction: blanks the ruling and fills a default note when empty", () => {
    const v = finalizeVerdict(raw({ outOfJurisdiction: true, jurisdictionNote: "", findingsOfFact: [] }));
    expect(v.outOfJurisdiction).toBe(true);
    expect(v.jurisdictionNote.length).toBeGreaterThan(20);
    expect(v.headline).toBe("");
    expect(v.findingsOfFact).toHaveLength(3);
    expect(VerdictSchema.safeParse(v).success).toBe(true);

    const blank = finalizeVerdict(raw({ outOfJurisdiction: true, jurisdictionNote: "   \n " }));
    expect(blank.jurisdictionNote).toBe(v.jurisdictionNote);
  });

  it("out of jurisdiction: keeps and clamps a provided note", () => {
    expect(finalizeVerdict(raw({ outOfJurisdiction: true, jurisdictionNote: "Please talk to someone." })).jurisdictionNote).toBe(
      "Please talk to someone.",
    );
    const long = finalizeVerdict(raw({ outOfJurisdiction: true, jurisdictionNote: words(300) }));
    expect(long.jurisdictionNote.length).toBeLessThanOrEqual(VERDICT_LIMITS.jurisdictionNote);
    expect(VerdictSchema.safeParse(long).success).toBe(true);
  });

  it("always produces a VerdictSchema-valid verdict, even from very long input", () => {
    const huge = words(2000);
    const noSpaces = "x".repeat(5000);
    for (const s of [huge, noSpaces]) {
      const v = finalizeVerdict(
        raw({
          headline: s,
          findingsOfFact: [s, s, s, s],
          conclusion: s,
          citedPrecedent: s,
          order: "IT IS HEREBY ORDERED that " + s,
          sentence: s,
          dissent: s,
        }),
      );
      const parsed = VerdictSchema.safeParse(v);
      expect(parsed.success).toBe(true);
      expect(v.headline.length).toBeLessThanOrEqual(VERDICT_LIMITS.headline);
      for (const f of v.findingsOfFact) expect(f.length).toBeLessThanOrEqual(VERDICT_LIMITS.finding);
      expect(v.conclusion.length).toBeLessThanOrEqual(VERDICT_LIMITS.conclusion);
      expect(v.citedPrecedent.length).toBeLessThanOrEqual(VERDICT_LIMITS.citedPrecedent);
      expect(v.order.length).toBeLessThanOrEqual(VERDICT_LIMITS.order);
      expect(v.sentence.length).toBeLessThanOrEqual(VERDICT_LIMITS.sentence);
      expect(v.dissent.length).toBeLessThanOrEqual(VERDICT_LIMITS.dissent);
    }
  });

  it("accepts text exactly at each limit unchanged", () => {
    const at = (n: number) => "a".repeat(n);
    const v = finalizeVerdict(
      raw({
        headline: at(60),
        findingsOfFact: [at(240), at(240), at(240)],
        conclusion: at(600),
        citedPrecedent: at(220),
        order: at(400),
        sentence: at(240),
        dissent: at(200),
      }),
    );
    expect(v.headline).toBe(at(60));
    expect(v.conclusion).toBe(at(600));
    expect(VerdictSchema.safeParse(v).success).toBe(true);
  });
});

describe("finalizeVerdict: deliberation fields", () => {
  const c = (point: string, analysis: string, favors: string = "plaintiff", weight: string = "minor") =>
    ({ point, analysis, favors, weight }) as ModelVerdict["considerations"][number];

  it("passes considerations, bias disclosure and monologue through", () => {
    const r = raw();
    const v = finalizeVerdict(r);
    expect(v.considerations).toEqual(r.considerations);
    expect(v.biasDisclosure).toBe(r.biasDisclosure);
    expect(v.monologue).toEqual(r.monologue);
  });

  it("exports the three favors values and the new limits", () => {
    expect([...FAVORS]).toEqual(["plaintiff", "defendant", "neither"]);
    expect(VERDICT_LIMITS).toMatchObject({
      point: 70,
      analysis: 480,
      biasDisclosure: 260,
      monologueLine: 180,
      maxConsiderations: 4,
      maxMonologue: 5,
    });
  });

  it("clamps point, analysis, biasDisclosure and monologue lines", () => {
    const v = finalizeVerdict(
      raw({
        considerations: [c(words(40), words(200)), c(words(40), words(200), "defendant")],
        biasDisclosure: words(200),
        monologue: [words(100), words(100)],
      }),
    );
    for (const k of v.considerations) {
      expect(k.point.length).toBeLessThanOrEqual(VERDICT_LIMITS.point);
      expect(k.point.endsWith("…")).toBe(true);
      expect(k.analysis.length).toBeLessThanOrEqual(VERDICT_LIMITS.analysis);
      expect(k.analysis.endsWith("…")).toBe(true);
    }
    expect(v.biasDisclosure.length).toBeLessThanOrEqual(VERDICT_LIMITS.biasDisclosure);
    expect(v.biasDisclosure.endsWith("…")).toBe(true);
    for (const line of v.monologue) expect(line.length).toBeLessThanOrEqual(VERDICT_LIMITS.monologueLine);
    expect(VerdictSchema.safeParse(v).success).toBe(true);
  });

  it("keeps text exactly at the new limits unchanged", () => {
    const at = (n: number) => "a".repeat(n);
    const v = finalizeVerdict(
      raw({
        considerations: [c(at(70), at(280)), c(at(70), at(280))],
        biasDisclosure: at(260),
        monologue: [at(130)],
      }),
    );
    expect(v.considerations[0]).toEqual({ point: at(70), analysis: at(280), favors: "plaintiff", weight: "minor" });
    expect(v.biasDisclosure).toBe(at(260));
    expect(v.monologue).toEqual([at(130)]);
  });

  it("coerces unknown favors to neither and keeps valid ones", () => {
    const v = finalizeVerdict(
      raw({
        considerations: [
          c("Point one", "Analysis one.", "plaintiff"),
          c("Point two", "Analysis two.", "defendant"),
          c("Point three", "Analysis three.", "neither"),
          c("Point four", "Analysis four.", "the cat"),
        ],
      }),
    );
    expect(v.considerations.map((k) => k.favors)).toEqual(["plaintiff", "defendant", "neither", "neither"]);
    const missing = finalizeVerdict(
      raw({
        considerations: [
          { point: "A", analysis: "B", weight: "minor" } as ModelVerdict["considerations"][number],
          c("C", "D", "PLAINTIFF"),
        ],
      }),
    );
    expect(missing.considerations.map((k) => k.favors)).toEqual(["neither", "neither"]);
  });

  it("drops empty considerations and keeps at most 4", () => {
    const v = finalizeVerdict(
      raw({
        considerations: [
          c("  ", "No label."),
          c("No analysis", "   "),
          c("1", "a"),
          c("2", "b"),
          c("3", "c"),
          c("4", "d"),
          c("5", "e"),
        ],
      }),
    );
    expect(v.considerations.map((k) => k.point)).toEqual(["1", "2", "3", "4"]);
    expect(v.considerations).toHaveLength(VERDICT_LIMITS.maxConsiderations);
  });

  it("keeps key facts, clamps them, and drops empty ones", () => {
    const v = finalizeVerdict(
      raw({
        keyFacts: [
          { fact: "x".repeat(400), favors: "plaintiff", why: "Because." },
          { fact: " ", favors: "defendant", why: "Dropped." },
          { fact: "Real fact.", favors: "bogus" as never, why: "Odd side." },
        ],
      }),
    );
    expect(v.keyFacts).toHaveLength(2);
    expect(v.keyFacts[0].fact.length).toBeLessThanOrEqual(VERDICT_LIMITS.fact);
    expect(v.keyFacts[1].favors).toBe("neither");
  });

  it("drops blank monologue lines and keeps at most 5", () => {
    const v = finalizeVerdict(raw({ monologue: ["", "one", "  \n ", "two", "three", "four", "five", "six"] }));
    expect(v.monologue).toEqual(["one", "two", "three", "four", "five"]);
  });

  it("throws VerdictFormatError with fewer than 2 usable considerations", () => {
    expect(() => finalizeVerdict(raw({ considerations: [] }))).toThrow(VerdictFormatError);
    expect(() => finalizeVerdict(raw({ considerations: [c("Only", "one.")] }))).toThrow(/at least 2 considerations, got 1/);
    expect(() => finalizeVerdict(raw({ considerations: [c("One", "ok."), c(" ", " ")] }))).toThrow(VerdictFormatError);
  });

  it("throws VerdictFormatError when no monologue line remains", () => {
    expect(() => finalizeVerdict(raw({ monologue: [] }))).toThrow(VerdictFormatError);
    expect(() => finalizeVerdict(raw({ monologue: ["   ", ""] }))).toThrow(VerdictFormatError);
  });

  it("out of jurisdiction: empties the deliberation fields and never throws for them", () => {
    const v = finalizeVerdict(
      raw({
        outOfJurisdiction: true,
        considerations: [c("A", "B"), c("C", "D")],
        biasDisclosure: "I am biased.",
        monologue: ["Hello."],
      }),
    );
    expect(v.considerations).toEqual([]);
    expect(v.biasDisclosure).toBe("");
    expect(v.monologue).toEqual([]);

    const empty = finalizeVerdict(raw({ outOfJurisdiction: true, considerations: [], monologue: [] }));
    expect(empty.considerations).toEqual([]);
    expect(VerdictSchema.safeParse(empty).success).toBe(true);
  });
});

describe("finalizeVerdict: reasoning fields", () => {
  const k = (weight: unknown, favors = "plaintiff") =>
    ({ point: "A point", analysis: "An analysis.", favors, weight }) as ModelVerdict["considerations"][number];

  it("passes question, steelman, decidingFactor, holding and goingForward through", () => {
    const r = raw();
    const v = finalizeVerdict(r);
    expect(v.question).toBe(r.question);
    expect(v.steelman).toEqual(r.steelman);
    expect(v.decidingFactor).toBe(r.decidingFactor);
    expect(v.holding).toBe(r.holding);
    expect(v.goingForward).toBe(r.goingForward);
    expect(v.considerations.map((c) => c.weight)).toEqual(["decisive", "minor"]);
  });

  it("exports the weights and the new limits", () => {
    expect([...WEIGHTS]).toEqual(["decisive", "significant", "minor"]);
    expect(VERDICT_LIMITS).toMatchObject({ question: 160, holding: 260, steelman: 400, decidingFactor: 400, goingForward: 240 });
  });

  it("clamps every new text field to its limit", () => {
    for (const s of [words(400), "x".repeat(2000)]) {
      const v = finalizeVerdict(
        raw({ question: s, steelman: { plaintiff: s, defendant: s }, decidingFactor: s, holding: s, goingForward: s }),
      );
      expect(v.question.length).toBeLessThanOrEqual(VERDICT_LIMITS.question);
      expect(v.steelman.plaintiff.length).toBeLessThanOrEqual(VERDICT_LIMITS.steelman);
      expect(v.steelman.defendant.length).toBeLessThanOrEqual(VERDICT_LIMITS.steelman);
      expect(v.decidingFactor.length).toBeLessThanOrEqual(VERDICT_LIMITS.decidingFactor);
      expect(v.holding.length).toBeLessThanOrEqual(VERDICT_LIMITS.holding);
      expect(v.goingForward.length).toBeLessThanOrEqual(VERDICT_LIMITS.goingForward);
      for (const t of [v.question, v.steelman.plaintiff, v.steelman.defendant, v.decidingFactor, v.holding, v.goingForward]) {
        expect(t.endsWith("…")).toBe(true);
      }
      expect(VerdictSchema.safeParse(v).success).toBe(true);
    }
  });

  it("keeps the new fields unchanged exactly at their limits", () => {
    const at = (n: number) => "a".repeat(n);
    const v = finalizeVerdict(
      raw({
        question: at(160),
        steelman: { plaintiff: at(260), defendant: at(260) },
        decidingFactor: at(260),
        holding: at(220),
        goingForward: at(240),
      }),
    );
    expect(v.question).toBe(at(160));
    expect(v.steelman).toEqual({ plaintiff: at(260), defendant: at(260) });
    expect(v.decidingFactor).toBe(at(260));
    expect(v.holding).toBe(at(220));
    expect(v.goingForward).toBe(at(240));
  });

  it("keeps valid weights and coerces unknown or missing ones to significant", () => {
    const v = finalizeVerdict(raw({ considerations: [k("decisive"), k("minor"), k("huge"), k(undefined)] }));
    expect(v.considerations.map((c) => c.weight)).toEqual(["decisive", "minor", "significant", "significant"]);
    const w = finalizeVerdict(raw({ considerations: [k("significant"), k("DECISIVE")] }));
    expect(w.considerations.map((c) => c.weight)).toEqual(["significant", "significant"]);
  });

  it("fills a missing steelman with empty strings", () => {
    const v = finalizeVerdict(raw({ steelman: undefined as unknown as ModelVerdict["steelman"] }));
    expect(v.steelman).toEqual({ plaintiff: "", defendant: "" });
    const half = finalizeVerdict(
      raw({ steelman: { plaintiff: "Only mine." } as unknown as ModelVerdict["steelman"] }),
    );
    expect(half.steelman).toEqual({ plaintiff: "Only mine.", defendant: "" });
    expect(VerdictSchema.safeParse(half).success).toBe(true);
  });

  it("optional reasoning fields may be empty or missing", () => {
    const v = finalizeVerdict(
      raw({
        question: "",
        decidingFactor: undefined as unknown as string,
        goingForward: "   ",
      }),
    );
    expect(v.question).toBe("");
    expect(v.decidingFactor).toBe("");
    expect(v.goingForward).toBe("");
  });

  it("requires a holding for an in-jurisdiction verdict", () => {
    expect(() => finalizeVerdict(raw({ holding: "" }))).toThrow(VerdictFormatError);
    expect(() => finalizeVerdict(raw({ holding: "  \n  " }))).toThrow(/missing its holding/);
    expect(() => finalizeVerdict(raw({ holding: undefined as unknown as string }))).toThrow(VerdictFormatError);
  });

  it("out of jurisdiction: empties all reasoning fields and needs no holding", () => {
    const v = finalizeVerdict(
      raw({
        outOfJurisdiction: true,
        question: "Q?",
        steelman: { plaintiff: "P", defendant: "D" },
        decidingFactor: "F",
        holding: "",
        goingForward: "G",
      }),
    );
    expect(v.question).toBe("");
    expect(v.steelman).toEqual({ plaintiff: "", defendant: "" });
    expect(v.decidingFactor).toBe("");
    expect(v.holding).toBe("");
    expect(v.goingForward).toBe("");
    expect(VerdictSchema.safeParse(v).success).toBe(true);
  });
});

describe("grounding instructions sent to the model", () => {
  const findings = ModelVerdictSchema.shape.findingsOfFact.description ?? "";
  const keyFact = ModelVerdictSchema.shape.keyFacts.element.shape.fact.description ?? "";
  // The JSON schema that requestVerdict sends in output_config.format.
  const sent = JSON.stringify(zodOutputFormat(ModelVerdictSchema));
  const inSent = (text: string) => sent.includes(JSON.stringify(text).slice(1, -1));

  it("findings must be attributed, may cite the dispute as filed, and may not invent", () => {
    expect(findings).toContain("Attribute each to the party who stated it or plainly admitted it.");
    expect(findings).toContain("the dispute as filed, attributed to the filing");
    expect(findings).toContain("Do not invent events or present disputed claims or inferences as established facts.");
  });

  it("key facts must be attributed to the party who wrote them and may not be inferred", () => {
    expect(keyFact).toContain("attributed to the party who wrote it");
    expect(keyFact).toContain("Only what a party stated or plainly admitted");
    expect(keyFact).toContain("never an inferred event or a disputed claim presented as established");
    expect(keyFact).not.toContain("or name the concrete fact");
  });

  it("both descriptions reach the request's JSON schema unchanged", () => {
    expect(inSent(findings)).toBe(true);
    expect(inSent(keyFact)).toBe(true);
  });
});

describe("clampText", () => {
  it("returns short text unchanged (whitespace collapsed)", () => {
    expect(clampText("  hello   there \n friend ", 50)).toBe("hello there friend");
  });

  it("cuts at a word boundary when one is near the end", () => {
    expect(clampText("aaaa bbbb cccc dddd", 16)).toBe("aaaa bbbb cccc…");
  });

  it("hard-cuts when the last space is too early", () => {
    const out = clampText("hi " + "x".repeat(50), 20);
    expect(out).toBe("hi " + "x".repeat(16) + "…");
    expect(out.length).toBe(20);
  });

  it("strips trailing punctuation before the ellipsis", () => {
    expect(clampText("alpha beta gamma, delta epsilon", 18)).toBe("alpha beta gamma…");
  });

  it("never exceeds max", () => {
    for (let max = 2; max < 80; max++) {
      expect(clampText(words(50), max).length).toBeLessThanOrEqual(max);
    }
  });
});

describe("toSpeech", () => {
  it("leaves short arguments alone", () => {
    const s = "I paid for the dumplings.";
    expect(toSpeech(s)).toEqual({ text: s, cutOff: false });
  });

  it("allows a little slack past the limit", () => {
    const s = "a".repeat(SPEECH_LIMIT + 10);
    expect(toSpeech(s)).toEqual({ text: s, cutOff: false });
  });

  it("trails off long arguments with an em dash", () => {
    const s = words(60);
    const r = toSpeech(s);
    expect(r.cutOff).toBe(true);
    expect(r.text.endsWith("—")).toBe(true);
    expect(r.text.length).toBeLessThanOrEqual(SPEECH_LIMIT + 1);
    expect(s.startsWith(r.text.slice(0, -1))).toBe(true);
    // Cut on a word boundary
    expect(r.text.slice(0, -1).endsWith(" ")).toBe(false);
  });

  it("works for a 400 character argument without spaces", () => {
    const r = toSpeech("z".repeat(400));
    expect(r.cutOff).toBe(true);
    expect(r.text).toBe("z".repeat(SPEECH_LIMIT) + "—");
  });
});

describe("SAMPLE_CASES", () => {
  it("has at least 8 cases", () => {
    expect(SAMPLE_CASES.length).toBeGreaterThanOrEqual(8);
  });

  it.each(SAMPLE_CASES.map((c, i) => [i, c.dispute, c] as const))("sample %i (%s) validates", (_i, _d, c) => {
    for (const judge of JUDGE_IDS) {
      const r = validateDraft({ ...c, judge });
      expect(r.ok ? {} : r.errors).toEqual({});
    }
  });
});

describe("sprites", () => {
  const allowed = new Set([...Object.keys(CODES), ".", "h", "q"]);

  const matrices: [string, Matrix][] = [
    ["LITIGANT_BODY", chars.LITIGANT_BODY],
    ["LITIGANT_BOW", chars.LITIGANT_BOW],
    ["LITIGANT_COWLICK", chars.LITIGANT_COWLICK],
    ["LITIGANT_EYES", chars.LITIGANT_EYES],
    ["LITIGANT_MOUTH_CLOSED", chars.LITIGANT_MOUTH_CLOSED],
    ["LITIGANT_MOUTH_OPEN", chars.LITIGANT_MOUTH_OPEN],
    ["LITIGANT_ARM", chars.LITIGANT_ARM],
    ["WIG", chars.WIG],
    ["GAVEL", chars.GAVEL],
    ["PAW(o)", chars.PAW("o")],
    ["PUDDLE(p)", chars.PUDDLE("p")],
    ["PAPER", chars.PAPER],
    ["CLOUD", chars.CLOUD],
  ];
  for (const [id, j] of Object.entries(chars.JUDGE_SPRITES)) {
    matrices.push([`${id}.body`, j.body], [`${id}.eyes`, j.eyes], [`${id}.mouth`, j.mouth], [`${id}.mouthOpen`, j.mouthOpen]);
    matrices.push([`PAW(${id})`, chars.PAW(j.paw)]);
  }
  for (const juror of chars.JURORS) matrices.push([`juror ${juror.name}`, juror.matrix]);

  it("covers all three judges and six jurors", () => {
    expect(Object.keys(chars.JUDGE_SPRITES).sort()).toEqual([...JUDGE_IDS].sort());
    expect(chars.JURORS.length).toBeGreaterThanOrEqual(6);
  });

  it.each(matrices)("%s is rectangular and uses known codes", (_name, m) => {
    expect(m.length).toBeGreaterThan(0);
    const width = m[0].length;
    expect(width).toBeGreaterThan(0);
    m.forEach((row, i) => expect(row.length, `row ${i}`).toBe(width));
    const bad = [...new Set(m.join(""))].filter((ch) => !allowed.has(ch));
    expect(bad).toEqual([]);
  });

  it("judge paw codes are palette codes", () => {
    for (const j of Object.values(chars.JUDGE_SPRITES)) expect(CODES[j.paw]).toBeDefined();
  });
});

describe("attribution and naming instructions on the reasoning fields", () => {
  const shape = ModelVerdictSchema.shape;
  const sent = JSON.stringify(zodOutputFormat(ModelVerdictSchema));
  const inSent = (text: string) => sent.includes(JSON.stringify(text).slice(1, -1));
  const reasoning: [string, string][] = [
    ["steelman.plaintiff", shape.steelman.shape.plaintiff.description ?? ""],
    ["steelman.defendant", shape.steelman.shape.defendant.description ?? ""],
    ["considerations.analysis", shape.considerations.element.shape.analysis.description ?? ""],
    ["decidingFactor", shape.decidingFactor.description ?? ""],
    ["holding", shape.holding.description ?? ""],
    ["monologue", shape.monologue.description ?? ""],
  ];

  it.each(reasoning)("%s asks to attribute one party's claims, and reaches the request schema", (_field, description) => {
    expect(description).toContain(ATTRIBUTE_CLAIMS);
    expect(inSent(description)).toBe(true);
  });

  it("the monologue is told to use names, not inferred pronouns", () => {
    expect(shape.monologue.description).toContain(NAMES_NOT_PRONOUNS);
    expect(NAMES_NOT_PRONOUNS).toContain("never infer gender from a name");
  });
});
