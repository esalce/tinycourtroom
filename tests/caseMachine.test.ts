import { describe, expect, it } from "vitest";
import {
  caseReducer,
  createCaseMeta,
  initialCaseState,
  type CaseAction,
  type CaseMeta,
  type CaseState,
} from "@/lib/caseMachine";
import { EMPTY_DRAFT, type CaseInput, type FormDraft, type Verdict } from "@/lib/schema";

const draft: FormDraft = {
  dispute: "Who ate the last dumpling",
  plaintiffName: "Eddie",
  plaintiffArgument: "I paid for the dumplings and was saving the last one.",
  defendantName: "Sam",
  defendantArgument: "It sat unclaimed for forty minutes in a shared fridge.",
  judge: "mittens",
};

const input: CaseInput = {
  dispute: draft.dispute,
  plaintiff: { name: draft.plaintiffName, argument: draft.plaintiffArgument },
  defendant: { name: draft.defendantName, argument: draft.defendantArgument },
  judge: draft.judge,
};

const meta: CaseMeta = { caseNumber: "TC-2026-00042", filedOn: "Dec 16, 2026" };

const verdict: Verdict = {
  outOfJurisdiction: false,
  jurisdictionNote: "",
  question: "Whether Sam could eat the last dumpling Eddie paid for.",
  steelman: { plaintiff: "Eddie paid for it.", defendant: "It sat unclaimed for forty minutes." },
  keyFacts: [
    { fact: 'Sam: "It sat unclaimed for forty minutes in a shared fridge."', favors: "defendant", why: "Forty minutes in a shared fridge is a long time to leave food unmarked." },
    { fact: 'Eddie: "I paid for the dumplings."', favors: "plaintiff", why: "Paying for it gives Eddie a real claim, but not a label." },
  ],
  considerations: [
    { point: "Who paid for the dumplings", analysis: "Eddie paid. That is not nothing.", favors: "plaintiff", weight: "decisive" },
    { point: "The shared fridge", analysis: "A shared fridge is not a buffet.", favors: "neither", weight: "minor" },
  ],
  decidingFactor: "Eddie paid.",
  biasDisclosure: "I favor whoever was calmer.",
  winner: "plaintiff",
  holding: "Eddie wins: he paid for the dumpling.",
  monologue: ["I have read the filings.", "The Court finds..."],
  headline: "Court Sides With Eddie",
  findingsOfFact: ["One.", "Two.", "Three."],
  conclusion: "The dumpling was spoken for.",
  citedPrecedent: "Crumb v. Lid (Tiny Ct. 1987)",
  order: "Sam shall buy dumplings",
  sentence: "Sam shall make tea.",
  goingForward: "Ask before eating the last one.",
  dissent: "I would have shared. — a bunny",
};

function run(state: CaseState, ...actions: CaseAction[]): CaseState {
  return actions.reduce(caseReducer, state);
}

const filing = (): CaseState => run(initialCaseState, { type: "FILL", draft });
const inSession = () => run(filing(), { type: "SUBMIT", input, meta });
const deliberating = () => run(inSession(), { type: "TRIAL_DONE" });
const atVerdict = () => {
  const s = deliberating();
  return run(s, { type: "VERDICT_RECEIVED", requestId: s.requestId, verdict }, { type: "DELIBERATION_DONE" });
};
const atError = () => {
  const s = deliberating();
  return run(s, { type: "REQUEST_FAILED", requestId: s.requestId, message: "boom" }, { type: "DELIBERATION_DONE" });
};

describe("caseReducer: FILING", () => {
  it("starts in FILING with an empty draft", () => {
    expect(initialCaseState.phase).toBe("FILING");
    expect(initialCaseState.draft).toEqual(EMPTY_DRAFT);
    expect(initialCaseState.requestId).toBe(0);
    expect(initialCaseState.runId).toBe(0);
  });

  it("EDIT updates a single draft field", () => {
    const s = caseReducer(initialCaseState, { type: "EDIT", field: "dispute", value: "Socks" });
    expect(s.draft.dispute).toBe("Socks");
    expect(s.draft.plaintiffName).toBe("");
    expect(initialCaseState.draft.dispute).toBe("");
  });

  it("FILL replaces the whole draft with a copy", () => {
    const s = caseReducer(initialCaseState, { type: "FILL", draft });
    expect(s.draft).toEqual(draft);
    expect(s.draft).not.toBe(draft);
  });

  it("EDIT and FILL are no-ops outside FILING", () => {
    for (const s of [inSession(), deliberating(), atVerdict(), atError()]) {
      expect(caseReducer(s, { type: "EDIT", field: "dispute", value: "x" })).toBe(s);
      expect(caseReducer(s, { type: "FILL", draft: EMPTY_DRAFT })).toBe(s);
    }
  });

  it("SUBMIT moves to IN_SESSION and increments requestId and runId", () => {
    const before = filing();
    const s = caseReducer(before, { type: "SUBMIT", input, meta });
    expect(s.phase).toBe("IN_SESSION");
    expect(s.filed).toEqual(input);
    expect(s.meta).toEqual(meta);
    expect(s.requestId).toBe(before.requestId + 1);
    expect(s.runId).toBe(before.runId + 1);
    expect(s.replay).toBe(false);
    expect(s.verdict).toBeNull();
    expect(s.error).toBeNull();
  });

  it("SUBMIT is a no-op outside FILING", () => {
    for (const s of [inSession(), deliberating(), atVerdict(), atError()]) {
      expect(caseReducer(s, { type: "SUBMIT", input, meta })).toBe(s);
    }
  });
});

describe("caseReducer: responses", () => {
  it("VERDICT_RECEIVED with the current requestId stores the verdict (IN_SESSION and DELIBERATING)", () => {
    for (const base of [inSession(), deliberating()]) {
      const s = caseReducer(base, { type: "VERDICT_RECEIVED", requestId: base.requestId, verdict });
      expect(s.verdict).toEqual(verdict);
      expect(s.phase).toBe(base.phase);
    }
  });

  it("ignores stale VERDICT_RECEIVED and REQUEST_FAILED", () => {
    const s = inSession();
    expect(caseReducer(s, { type: "VERDICT_RECEIVED", requestId: s.requestId - 1, verdict })).toBe(s);
    expect(caseReducer(s, { type: "VERDICT_RECEIVED", requestId: s.requestId + 1, verdict })).toBe(s);
    expect(caseReducer(s, { type: "REQUEST_FAILED", requestId: s.requestId - 1, message: "x" })).toBe(s);
  });

  it("ignores responses in the wrong phase", () => {
    const f = filing();
    expect(caseReducer(f, { type: "VERDICT_RECEIVED", requestId: f.requestId, verdict })).toBe(f);
    expect(caseReducer(f, { type: "REQUEST_FAILED", requestId: f.requestId, message: "x" })).toBe(f);
    const v = atVerdict();
    expect(caseReducer(v, { type: "VERDICT_RECEIVED", requestId: v.requestId, verdict })).toBe(v);
    expect(caseReducer(v, { type: "REQUEST_FAILED", requestId: v.requestId, message: "x" })).toBe(v);
    const e = atError();
    expect(caseReducer(e, { type: "VERDICT_RECEIVED", requestId: e.requestId, verdict })).toBe(e);
    expect(caseReducer(e, { type: "REQUEST_FAILED", requestId: e.requestId, message: "x" })).toBe(e);
  });

  it("a stale response from a previous request is ignored after RETRY", () => {
    const e = atError();
    const oldId = e.requestId;
    const r = caseReducer(e, { type: "RETRY" });
    expect(caseReducer(r, { type: "VERDICT_RECEIVED", requestId: oldId, verdict })).toBe(r);
  });
});

describe("caseReducer: TRIAL_DONE / DELIBERATION_DONE", () => {
  it("TRIAL_DONE goes to DELIBERATING when no error arrived", () => {
    expect(deliberating().phase).toBe("DELIBERATING");
  });

  it("TRIAL_DONE keeps a verdict that arrived during IN_SESSION and goes to DELIBERATING", () => {
    const s0 = inSession();
    const s = run(s0, { type: "VERDICT_RECEIVED", requestId: s0.requestId, verdict }, { type: "TRIAL_DONE" });
    expect(s.phase).toBe("DELIBERATING");
    expect(s.verdict).toEqual(verdict);
  });

  it("TRIAL_DONE goes to ERROR if an error arrived during IN_SESSION", () => {
    const s0 = inSession();
    const s = run(s0, { type: "REQUEST_FAILED", requestId: s0.requestId, message: "nope" }, { type: "TRIAL_DONE" });
    expect(s.phase).toBe("ERROR");
    expect(s.error).toBe("nope");
  });

  it("TRIAL_DONE is a no-op outside IN_SESSION", () => {
    for (const s of [filing(), deliberating(), atVerdict(), atError()]) {
      expect(caseReducer(s, { type: "TRIAL_DONE" })).toBe(s);
    }
  });

  it("DELIBERATION_DONE stays put while nothing has arrived", () => {
    const s = deliberating();
    expect(caseReducer(s, { type: "DELIBERATION_DONE" })).toBe(s);
  });

  it("DELIBERATION_DONE goes to VERDICT with a verdict", () => {
    const s = atVerdict();
    expect(s.phase).toBe("VERDICT");
    expect(s.verdict).toEqual(verdict);
  });

  it("DELIBERATION_DONE goes to ERROR with an error", () => {
    const s = atError();
    expect(s.phase).toBe("ERROR");
    expect(s.error).toBe("boom");
  });

  it("DELIBERATION_DONE is a no-op outside DELIBERATING", () => {
    for (const s of [filing(), inSession(), atVerdict(), atError()]) {
      expect(caseReducer(s, { type: "DELIBERATION_DONE" })).toBe(s);
    }
  });
});

describe("caseReducer: ERROR recovery", () => {
  it("RETRY goes to DELIBERATING with a new requestId and keeps draft and filed input", () => {
    const e = atError();
    const s = caseReducer(e, { type: "RETRY" });
    expect(s.phase).toBe("DELIBERATING");
    expect(s.requestId).toBe(e.requestId + 1);
    expect(s.runId).toBe(e.runId);
    expect(s.error).toBeNull();
    expect(s.verdict).toBeNull();
    expect(s.draft).toEqual(draft);
    expect(s.filed).toEqual(input);
    expect(s.meta).toEqual(meta);
  });

  it("RETRY then success reaches VERDICT", () => {
    const r = caseReducer(atError(), { type: "RETRY" });
    const s = run(r, { type: "VERDICT_RECEIVED", requestId: r.requestId, verdict }, { type: "DELIBERATION_DONE" });
    expect(s.phase).toBe("VERDICT");
  });

  it("RETRY is a no-op outside ERROR", () => {
    for (const s of [filing(), inSession(), deliberating(), atVerdict()]) {
      expect(caseReducer(s, { type: "RETRY" })).toBe(s);
    }
  });

  it("EDIT_CASE returns to FILING and keeps the form input", () => {
    const s = caseReducer(atError(), { type: "EDIT_CASE" });
    expect(s.phase).toBe("FILING");
    expect(s.draft).toEqual(draft);
    expect(s.error).toBeNull();
    expect(s.verdict).toBeNull();
    // And can be edited and resubmitted
    const edited = caseReducer(s, { type: "EDIT", field: "dispute", value: "Who ate both dumplings" });
    expect(edited.draft.dispute).toBe("Who ate both dumplings");
    const resubmitted = caseReducer(edited, { type: "SUBMIT", input, meta });
    expect(resubmitted.phase).toBe("IN_SESSION");
    expect(resubmitted.requestId).toBe(s.requestId + 1);
  });

  it("EDIT_CASE is a no-op outside ERROR", () => {
    for (const s of [filing(), inSession(), deliberating(), atVerdict()]) {
      expect(caseReducer(s, { type: "EDIT_CASE" })).toBe(s);
    }
  });
});

describe("caseReducer: VERDICT", () => {
  it("REPLAY re-runs the trial without a new request", () => {
    const v = atVerdict();
    const s = caseReducer(v, { type: "REPLAY" });
    expect(s.phase).toBe("IN_SESSION");
    expect(s.replay).toBe(true);
    expect(s.verdict).toBe(v.verdict);
    expect(s.requestId).toBe(v.requestId);
    expect(s.runId).toBe(v.runId + 1);
  });

  it("a replay flows back to VERDICT through TRIAL_DONE and DELIBERATION_DONE", () => {
    const s = run(atVerdict(), { type: "REPLAY" }, { type: "TRIAL_DONE" }, { type: "DELIBERATION_DONE" });
    expect(s.phase).toBe("VERDICT");
    expect(s.verdict).toEqual(verdict);
  });

  it("REPLAY is a no-op outside VERDICT", () => {
    for (const s of [filing(), inSession(), deliberating(), atError()]) {
      expect(caseReducer(s, { type: "REPLAY" })).toBe(s);
    }
  });

  it("SUBMIT after a REPLAY clears the replay flag", () => {
    const s = run(atVerdict(), { type: "NEW_CASE" }, { type: "FILL", draft }, { type: "SUBMIT", input, meta });
    expect(s.replay).toBe(false);
  });

  it("NEW_CASE resets the draft but keeps the judge choice and counters", () => {
    for (const base of [atVerdict(), atError()]) {
      const s = caseReducer(base, { type: "NEW_CASE" });
      expect(s.phase).toBe("FILING");
      expect(s.draft).toEqual({ ...EMPTY_DRAFT, judge: "mittens" });
      expect(s.filed).toBeNull();
      expect(s.meta).toBeNull();
      expect(s.verdict).toBeNull();
      expect(s.error).toBeNull();
      expect(s.replay).toBe(false);
      expect(s.requestId).toBe(base.requestId);
      expect(s.runId).toBe(base.runId);
    }
  });

  it("NEW_CASE is a no-op in FILING, IN_SESSION and DELIBERATING", () => {
    for (const s of [filing(), inSession(), deliberating()]) {
      expect(caseReducer(s, { type: "NEW_CASE" })).toBe(s);
    }
  });

  it("unknown actions return the same state", () => {
    const s = filing();
    expect(caseReducer(s, { type: "NOPE" } as unknown as CaseAction)).toBe(s);
  });
});

describe("createCaseMeta", () => {
  it("formats case number and filing date from injected clock and rand", () => {
    const m = createCaseMeta(new Date(2026, 11, 16, 12), () => 0.42);
    expect(m.caseNumber).toBe("TC-2026-42000");
    expect(m.caseNumber).toMatch(/^TC-\d{4}-\d{5}$/);
    expect(m.filedOn).toBe("Dec 16, 2026");
  });

  it("zero-pads small serials and never exceeds 5 digits", () => {
    expect(createCaseMeta(new Date(2026, 0, 2), () => 0).caseNumber).toBe("TC-2026-00000");
    expect(createCaseMeta(new Date(2026, 0, 2), () => 0.000075).caseNumber).toBe("TC-2026-00007");
    expect(createCaseMeta(new Date(2026, 0, 2), () => 0.999999).caseNumber).toBe("TC-2026-99999");
    expect(createCaseMeta(new Date(2026, 0, 2), () => 0).filedOn).toBe("Jan 2, 2026");
  });

  it("defaults produce a well-formed meta", () => {
    const m = createCaseMeta();
    expect(m.caseNumber).toMatch(/^TC-\d{4}-\d{5}$/);
    expect(m.filedOn).toMatch(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/);
  });
});
