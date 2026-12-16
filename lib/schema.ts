import { consistentSentences, contradictsWinner, fallbackConclusion, fallbackHeadline, fallbackHolding, fallbackLine, revealsOutcome, type Parties } from "./outcome";
import { z } from "zod";
import { JUDGE_IDS } from "./judges";

/* ------------------------------------------------------------------ */
/* Case input: shared by the form (client) and the API route (server)  */
/* ------------------------------------------------------------------ */

export const LIMITS = {
  dispute: { min: 5, max: 120 },
  name: { min: 1, max: 24 },
  argument: { min: 10, max: 400 },
} as const;

function party(role: "plaintiff" | "defendant") {
  const Role = role === "plaintiff" ? "The plaintiff" : "The defendant";
  return z.object({
    name: z
      .string({ message: `${Role} needs a name.` })
      .trim()
      .min(LIMITS.name.min, `${Role} needs a name.`)
      .max(LIMITS.name.max, `Keep ${role} names to ${LIMITS.name.max} characters or fewer.`),
    argument: z
      .string({ message: `${Role} needs to say something.` })
      .trim()
      .min(
        LIMITS.argument.min,
        `${Role}'s side needs at least ${LIMITS.argument.min} characters. Give the court something to work with.`,
      )
      .max(
        LIMITS.argument.max,
        `${Role}'s side is too long. Keep it under ${LIMITS.argument.max} characters.`,
      ),
  });
}

export const CaseInputSchema = z.object({
  dispute: z
    .string({ message: "Tell the court what the dispute is about." })
    .trim()
    .min(LIMITS.dispute.min, `Describe the dispute in at least ${LIMITS.dispute.min} characters.`)
    .max(LIMITS.dispute.max, `Keep the dispute under ${LIMITS.dispute.max} characters.`),
  plaintiff: party("plaintiff"),
  defendant: party("defendant"),
  judge: z.enum(JUDGE_IDS, { message: "Pick a judge." }),
});

export type CaseInput = z.infer<typeof CaseInputSchema>;

/** Flat form state used by the UI. */
export interface FormDraft {
  dispute: string;
  plaintiffName: string;
  plaintiffArgument: string;
  defendantName: string;
  defendantArgument: string;
  judge: (typeof JUDGE_IDS)[number];
}

export type FormField = keyof FormDraft;

export const EMPTY_DRAFT: FormDraft = {
  dispute: "",
  plaintiffName: "",
  plaintiffArgument: "",
  defendantName: "",
  defendantArgument: "",
  judge: "biscuit",
};

export function draftToInput(d: FormDraft): unknown {
  return {
    dispute: d.dispute,
    plaintiff: { name: d.plaintiffName, argument: d.plaintiffArgument },
    defendant: { name: d.defendantName, argument: d.defendantArgument },
    judge: d.judge,
  };
}

const PATH_TO_FIELD: Record<string, FormField> = {
  dispute: "dispute",
  "plaintiff.name": "plaintiffName",
  "plaintiff.argument": "plaintiffArgument",
  "defendant.name": "defendantName",
  "defendant.argument": "defendantArgument",
  judge: "judge",
};

export type FieldErrors = Partial<Record<FormField, string>>;

export function validateDraft(
  d: FormDraft,
): { ok: true; input: CaseInput } | { ok: false; errors: FieldErrors } {
  const result = CaseInputSchema.safeParse(draftToInput(d));
  if (result.success) return { ok: true, input: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = PATH_TO_FIELD[issue.path.join(".")];
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return { ok: false, errors };
}

/* ------------------------------------------------------------------ */
/* Verdict                                                             */
/* ------------------------------------------------------------------ */

export const WINNERS = ["plaintiff", "defendant", "both_guilty"] as const;
export type Winner = (typeof WINNERS)[number];

export const VERDICT_LIMITS = {
  headline: 60,
  finding: 240,
  conclusion: 600,
  citedPrecedent: 220,
  order: 400,
  sentence: 240,
  dissent: 200,
  jurisdictionNote: 600,
  point: 70,
  analysis: 480,
  fact: 180,
  factWhy: 260,
  maxKeyFacts: 4,
  biasDisclosure: 260,
  monologueLine: 180,
  maxConsiderations: 4,
  maxMonologue: 5,
  question: 160,
  holding: 260,
  steelman: 400,
  decidingFactor: 400,
  goingForward: 240,
} as const;

export const WEIGHTS = ["decisive", "significant", "minor"] as const;
export type Weight = (typeof WEIGHTS)[number];

export const FAVORS = ["plaintiff", "defendant", "neither"] as const;
export type Favors = (typeof FAVORS)[number];

/** Appended to every reasoning field, so one party's word is never passed off as fact. */
export const ATTRIBUTE_CLAIMS =
  'If you rely on something only one party said, say whose claim it is (for example "Dani says ...") and whether the other side disputed it.';
/** Appended where the judge speaks about the parties. */
export const NAMES_NOT_PRONOUNS = 'Refer to the parties by name or as "they"; never infer gender from a name.';

/**
 * The shape we ask the model for. Limits live in descriptions, not in the
 * schema, because structured outputs do not promise to enforce them.
 * `finalizeVerdict` enforces them in code.
 */
export const ModelVerdictSchema = z.object({
  outOfJurisdiction: z
    .boolean()
    .describe(
      "True only if the matter is not petty: abuse, violence, self-harm, a crime, or a real legal or medical problem.",
    ),
  jurisdictionNote: z
    .string()
    .describe(
      "Only when outOfJurisdiction is true: a brief, kind, plain-language message (no jokes) suggesting real help. Otherwise an empty string.",
    ),
  question: z
    .string()
    .describe("The question presented: the precise thing the Court must decide, in one plain sentence. Empty if out of jurisdiction."),
  steelman: z
    .object({
      plaintiff: z
        .string()
        .describe(`The plaintiff's strongest argument stated fairly, then plainly why it does or does not carry the day. Two or three sentences. ${ATTRIBUTE_CLAIMS}`),
      defendant: z
        .string()
        .describe(`The defendant's strongest argument stated fairly, then plainly why it does or does not carry the day. Two or three sentences. ${ATTRIBUTE_CLAIMS}`),
    })
    .describe("Each side's best case, in good faith, before you judge it."),
  keyFacts: z
    .array(
      z.object({
        fact: z
          .string()
          .describe("A specific detail from the filings that moved you, attributed to the party who wrote it (for example 'Dani: \"...\"' or 'Lena states that ...'). Quote their own words where you can. Only what a party stated or plainly admitted (a time, a number, a promise, an admission); never an inferred event or a disputed claim presented as established."),
        favors: z.enum(FAVORS).describe("Which side this fact helps."),
        why: z.string().describe("One or two sentences: why this fact matters to the outcome."),
      }),
    )
    .describe("2 to 4 key facts from the record that decided the case, each pulled from what the parties actually wrote. Empty if out of jurisdiction."),
  considerations: z
    .array(
      z.object({
        point: z.string().describe("A 3 to 8 word label for this consideration."),
        analysis: z
          .string()
          .describe(`Two to four sentences of real reasoning in your voice: name the norm at stake, point to the specific facts from the filings that bear on it, and explain why it cuts this way rather than the other. ${ATTRIBUTE_CLAIMS}`),
        favors: z.enum(FAVORS).describe("Which side this consideration favors."),
        weight: z.enum(WEIGHTS).describe("How much this consideration matters to the outcome."),
      }),
    )
    .describe("Your deliberation: 2 to 4 distinct considerations, weighed before you decide. Empty if out of jurisdiction."),
  decidingFactor: z
    .string()
    .describe(`The single consideration that settled the case and why it outweighs the other side's best point, in one or two sentences. ${ATTRIBUTE_CLAIMS} Empty if out of jurisdiction.`),
  biasDisclosure: z
    .string()
    .describe("First person, one or two sentences: which personal bias was in play and whether it affected the outcome. Empty if out of jurisdiction."),
  winner: z
    .enum(WINNERS)
    .describe('Who prevails, following from the considerations. Use "both_guilty" only when fault is genuinely shared, and then say how it splits.'),
  holding: z
    .string()
    .describe(`The bottom line in plain English: who wins and the core reason, one sentence. ${ATTRIBUTE_CLAIMS} Empty if out of jurisdiction.`),
  monologue: z
    .array(z.string())
    .describe(
      `4 or 5 lines (170 characters each at most) you say aloud from the bench before the gavel, building suspense: what the dispute comes down to (with the case's specific facts), the key fact or two the case turns on, each side's best point, and the question the Court must answer, ending on a line that leads into the gavel. Do not reveal or hint at the outcome: never say who wins, who you side with, who is right, whose point falls short or who is at fault; the reveal after the gavel does that. Use the parties' names. Never say \"guilty\". ${ATTRIBUTE_CLAIMS} ${NAMES_NOT_PRONOUNS} Empty if out of jurisdiction.`,
    ),
  headline: z
    .string()
    .describe("A grave, punchy headline for the ruling, agreeing with the winner. 60 characters at most. Leave \"guilty\" and \"not guilty\" to the reveal."),
  findingsOfFact: z
    .array(z.string())
    .describe(
      "Exactly 3 findings of fact, one sentence each, each using specific details from the arguments. Attribute each to the party who stated it or plainly admitted it. If the filings are too thin for three, one finding may describe the dispute as filed, attributed to the filing. Do not invent events or present disputed claims or inferences as established facts.",
    ),
  conclusion: z
    .string()
    .describe("Conclusions of law in 2 to 3 sentences, in a formal judicial register."),
  citedPrecedent: z
    .string()
    .describe(
      "One invented, obviously silly case citation with a one-clause holding, e.g. 'Crumb v. Lid (Tiny Ct. 1987)'. Never a real case or statute.",
    ),
  order: z
    .string()
    .describe(
      'Completes the sentence "IT IS HEREBY ORDERED that ..." Do not repeat those words. One sentence.',
    ),
  sentence: z
    .string()
    .describe("A harmless, cheap penalty that can be completed today. One sentence."),
  goingForward: z
    .string()
    .describe("A practical rule both parties should follow from now on so this does not happen again. One sentence."),
  dissent: z.string().describe("One line of dissent from a tiny juror, signed with their species."),
});

export type ModelVerdict = z.infer<typeof ModelVerdictSchema>;

/** The verdict as the app uses it, after enforcement. */
export const VerdictSchema = z.object({
  outOfJurisdiction: z.boolean(),
  jurisdictionNote: z.string().max(VERDICT_LIMITS.jurisdictionNote),
  question: z.string().max(VERDICT_LIMITS.question),
  steelman: z.object({
    plaintiff: z.string().max(VERDICT_LIMITS.steelman),
    defendant: z.string().max(VERDICT_LIMITS.steelman),
  }),
  keyFacts: z
    .array(
      z.object({
        fact: z.string().max(VERDICT_LIMITS.fact),
        favors: z.enum(FAVORS),
        why: z.string().max(VERDICT_LIMITS.factWhy),
      }),
    )
    .max(VERDICT_LIMITS.maxKeyFacts),
  considerations: z
    .array(
      z.object({
        point: z.string().max(VERDICT_LIMITS.point),
        analysis: z.string().max(VERDICT_LIMITS.analysis),
        favors: z.enum(FAVORS),
        weight: z.enum(WEIGHTS),
      }),
    )
    .max(VERDICT_LIMITS.maxConsiderations),
  decidingFactor: z.string().max(VERDICT_LIMITS.decidingFactor),
  biasDisclosure: z.string().max(VERDICT_LIMITS.biasDisclosure),
  winner: z.enum(WINNERS),
  holding: z.string().max(VERDICT_LIMITS.holding),
  monologue: z.array(z.string().max(VERDICT_LIMITS.monologueLine)).max(VERDICT_LIMITS.maxMonologue),
  headline: z.string().max(VERDICT_LIMITS.headline),
  findingsOfFact: z.array(z.string().max(VERDICT_LIMITS.finding)).length(3),
  conclusion: z.string().max(VERDICT_LIMITS.conclusion),
  citedPrecedent: z.string().max(VERDICT_LIMITS.citedPrecedent),
  order: z.string().max(VERDICT_LIMITS.order),
  sentence: z.string().max(VERDICT_LIMITS.sentence),
  goingForward: z.string().max(VERDICT_LIMITS.goingForward),
  dissent: z.string().max(VERDICT_LIMITS.dissent),
});

export type Verdict = z.infer<typeof VerdictSchema>;

export class VerdictFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VerdictFormatError";
  }
}

/** Shorten to `max` characters, cutting at a word boundary when possible. */
export function clampText(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const slice = t.slice(0, max - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > max * 0.6 ? slice.slice(0, lastSpace) : slice;
  return cut.replace(/[\s,;:.\-–—]+$/, "") + "…";
}

const DEFAULT_JURISDICTION_NOTE =
  "This sounds like more than a petty dispute, and it deserves real care. " +
  "Please talk to someone you trust, or reach out to a qualified professional or local support service.";

/**
 * Enforce counts and lengths on what the model returned. Throws VerdictFormatError.
 * `parties` (the filed names) lets the outcome check tell names from guilt words
 * and see who a phrase is about; without it the check is name-blind.
 */
export function finalizeVerdict(raw: ModelVerdict, parties?: Parties): Verdict {
  if (raw.outOfJurisdiction) {
    const note = clampText(raw.jurisdictionNote ?? "", VERDICT_LIMITS.jurisdictionNote);
    return {
      outOfJurisdiction: true,
      jurisdictionNote: note || DEFAULT_JURISDICTION_NOTE,
      question: "",
      steelman: { plaintiff: "", defendant: "" },
      keyFacts: [],
      considerations: [],
      decidingFactor: "",
      biasDisclosure: "",
      winner: "both_guilty",
      holding: "",
      monologue: [],
      headline: "",
      findingsOfFact: ["", "", ""],
      conclusion: "",
      citedPrecedent: "",
      order: "",
      sentence: "",
      goingForward: "",
      dissent: "",
    };
  }

  const findings = (raw.findingsOfFact ?? [])
    .map((f) => clampText(String(f), VERDICT_LIMITS.finding))
    .filter(Boolean);
  if (findings.length < 3) {
    throw new VerdictFormatError(`Expected 3 findings of fact, got ${findings.length}.`);
  }

  const considerations = (raw.considerations ?? [])
    .map((c) => ({
      point: clampText(String(c?.point ?? ""), VERDICT_LIMITS.point),
      analysis: clampText(String(c?.analysis ?? ""), VERDICT_LIMITS.analysis),
      favors: FAVORS.includes(c?.favors) ? c.favors : ("neither" as const),
      weight: WEIGHTS.includes(c?.weight) ? c.weight : ("significant" as const),
    }))
    .filter((c) => c.point && c.analysis)
    .slice(0, VERDICT_LIMITS.maxConsiderations);
  if (considerations.length < 2) {
    throw new VerdictFormatError(`Expected at least 2 considerations, got ${considerations.length}.`);
  }

  const keyFacts = (raw.keyFacts ?? [])
    .map((k) => ({
      fact: clampText(String(k?.fact ?? ""), VERDICT_LIMITS.fact),
      favors: FAVORS.includes(k?.favors) ? k.favors : ("neither" as const),
      why: clampText(String(k?.why ?? ""), VERDICT_LIMITS.factWhy),
    }))
    .filter((k) => k.fact && k.why)
    .slice(0, VERDICT_LIMITS.maxKeyFacts);

  const monologue = (raw.monologue ?? [])
    .map((l) => clampText(String(l), VERDICT_LIMITS.monologueLine))
    .filter(Boolean)
    .slice(0, VERDICT_LIMITS.maxMonologue);
  if (monologue.length < 1) {
    throw new VerdictFormatError("The judge said nothing from the bench.");
  }
  // The monologue is spoken before the gavel. Drop lines that contradict the
  // winner or give the outcome away; if none is left, lead into the gavel
  // without naming the outcome.
  const kept = monologue.filter((l) => !contradictsWinner(l, raw.winner, parties) && !revealsOutcome(l, parties));
  if (kept.length < monologue.length) {
    monologue.splice(0, monologue.length, ...(kept.length ? kept : [fallbackLine(raw.winner)]));
  }

  const order = clampText(
    (raw.order ?? "").replace(/^\s*it is hereby ordered,?\s*(that\s+)?/i, ""),
    VERDICT_LIMITS.order,
  );

  const verdict: Verdict = {
    outOfJurisdiction: false,
    jurisdictionNote: "",
    question: clampText(raw.question ?? "", VERDICT_LIMITS.question),
    steelman: {
      plaintiff: clampText(raw.steelman?.plaintiff ?? "", VERDICT_LIMITS.steelman),
      defendant: clampText(raw.steelman?.defendant ?? "", VERDICT_LIMITS.steelman),
    },
    keyFacts,
    considerations,
    decidingFactor: clampText(raw.decidingFactor ?? "", VERDICT_LIMITS.decidingFactor),
    biasDisclosure: clampText(raw.biasDisclosure ?? "", VERDICT_LIMITS.biasDisclosure),
    winner: raw.winner,
    holding: (() => {
      const h = clampText(raw.holding ?? "", VERDICT_LIMITS.holding);
      return h && consistentSentences(h, raw.winner, parties, fallbackHolding(raw.winner));
    })(),
    monologue,
    headline: (() => {
      const h = clampText(raw.headline ?? "", VERDICT_LIMITS.headline);
      return h && contradictsWinner(h, raw.winner, parties) ? fallbackHeadline(raw.winner) : h;
    })(),
    findingsOfFact: findings.slice(0, 3),
    conclusion: (() => {
      const c = clampText(raw.conclusion ?? "", VERDICT_LIMITS.conclusion);
      return c && consistentSentences(c, raw.winner, parties, fallbackConclusion(raw.winner));
    })(),
    citedPrecedent: clampText(raw.citedPrecedent ?? "", VERDICT_LIMITS.citedPrecedent),
    order,
    sentence: clampText(raw.sentence ?? "", VERDICT_LIMITS.sentence),
    goingForward: clampText(raw.goingForward ?? "", VERDICT_LIMITS.goingForward),
    dissent: clampText(raw.dissent ?? "", VERDICT_LIMITS.dissent),
  };

  for (const key of ["holding", "headline", "conclusion", "order", "sentence"] as const) {
    if (!verdict[key]) throw new VerdictFormatError(`The ruling is missing its ${key}.`);
  }
  if (!WINNERS.includes(verdict.winner)) {
    throw new VerdictFormatError("The ruling names no winner.");
  }
  return verdict;
}

/* ------------------------------------------------------------------ */
/* API envelopes                                                       */
/* ------------------------------------------------------------------ */

export type ApiErrorCode =
  | "invalid_input"
  | "rate_limited"
  | "timeout"
  | "refused"
  | "truncated"
  | "bad_output"
  | "upstream"
  | "unavailable"
  | "daily_cap"
  | "misconfigured";

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string };
}

export interface ApiVerdictBody {
  verdict: Verdict;
}
