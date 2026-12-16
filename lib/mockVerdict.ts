import type { JudgeId } from "./judges";
import { clampText, type CaseInput, type ModelVerdict } from "./schema";

/**
 * Canned verdicts for MOCK_VERDICT=true, so animation work never spends API credits.
 * Include "[ooj]" in the dispute to test the out-of-jurisdiction path,
 * "[fail]" to test the error path, and "[long]" to test maximum-length text.
 */

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const FLAVOR: Record<
  JudgeId,
  {
    precedent: string;
    dissent: string;
    tone: (w: string, l: string) => string;
    bias: string;
    monologue: (p: string, d: string) => string[];
    lens: string;
  }
> = {
  biscuit: {
    precedent:
      "Treat v. Crumb (Tiny Ct. 1994), holding that a snack left unattended remains beloved but not abandoned",
    dissent: "I would have shared. — Juror No. 2, a bunny",
    bias: "I admit I lean toward whoever shares snacks, and I could smell crumbs on this case from the bench.",
    lens: "Kindness shown",
    monologue: (p, d) => [
      `${p}. ${d}. You both spoke from the heart, possibly near a snack.`,
      "The Court considered feelings first, then facts, then briefly a biscuit, then facts again.",
      "Everyone is a good boy. And so, with great love, the Court finds…",
    ],
    tone: (w, l) =>
      `The Court, having been briefly distracted by the mention of snacks, finds that ${w} acted from the heart while ${l} acted from the stomach.`,
  },
  mittens: {
    precedent:
      "Nap v. Disturbance (Tiny Ct. 2011), holding that no matter is urgent enough to wake the bench",
    dissent: "Both of them should be in the yard. — Juror No. 5, a pig",
    bias: "I favor whoever made less noise. Neither of you qualifies, but one of you came closer.",
    lens: "Volume of fuss",
    monologue: (p, d) => [
      `${p}. ${d}. I have read your filings. All of them. Regrettably.`,
      "One of you made a scene. The other made a slightly smaller scene. That is the whole case.",
      "I was napping. I would like to resume. The Court finds…",
    ],
    tone: (w, l) =>
      `The Court has reviewed the filings with mounting fatigue. ${w} is marginally less tiresome than ${l}, which is the only finding this Court is prepared to make with any enthusiasm.`,
  },
  ribbit: {
    precedent:
      "In re the Great Lily Pad Partition (Pond Ct. 1802), holding that he who croaks first croaks rightly",
    dissent: "Precedent is a pond, and I would swim elsewhere. — Juror No. 3, a duck",
    bias: "I confess a reverence for whoever honored the old ways, and a deep suspicion of anything with a battery.",
    lens: "Fidelity to custom",
    monologue: (p, d) => [
      `The Pond asks but one question: who honored tradition, ${p} or ${d}?`,
      "The Court consulted the Doctrine of First Croak and the Lesser Customs of the Shallows.",
      "The waters have stilled. The tradition is clear. And so, the Court finds…",
    ],
    tone: (w, l) =>
      `Since time immemorial the customs of the Pond have favored the diligent over the opportunistic, and so it is here: ${w} upheld tradition, while ${l} sought to unmake it.`,
  },
};

export function mockModelVerdict(input: CaseInput): ModelVerdict {
  if (input.dispute.includes("[ooj]")) {
    return {
      outOfJurisdiction: true,
      jurisdictionNote:
        "This sounds like it might be more than a petty dispute, and you deserve real support. Please talk with someone you trust or a qualified professional.",
      considerations: [],
      biasDisclosure: "",
      winner: "both_guilty",
      monologue: [],
      headline: "",
      findingsOfFact: [],
      conclusion: "",
      citedPrecedent: "",
      order: "",
      sentence: "",
      dissent: "",
    };
  }

  const long = input.dispute.includes("[long]");
  const h = hash(input.dispute + input.plaintiff.argument + input.defendant.argument);
  const winner = (["plaintiff", "defendant", "both_guilty"] as const)[h % 3];
  const p = input.plaintiff.name;
  const d = input.defendant.name;
  const [w, l] = winner === "defendant" ? [d, p] : [p, d];
  const flavor = FLAVOR[input.judge];
  const pad = (s: string, n: number) => (long ? (s + " " + "Furthermore, the record is unambiguous on this point. ".repeat(8)).slice(0, n) : s);

  const headline = clampText(
    winner === "both_guilty" ? "Both Parties Found Guilty as Charged" : `Court Sides With ${w}; ${l} Ordered to Reflect`,
    60,
  );

  const favorW = winner === "defendant" ? "defendant" : "plaintiff";
  const favorL = favorW === "plaintiff" ? "defendant" : "plaintiff";
  const considerations: ModelVerdict["considerations"] = [
    {
      point: "What the dispute is really about",
      analysis: pad(`At bottom, this is a question of ${input.dispute.toLowerCase().replace(/[.?!]+$/, "")}, and nothing grander, however grandly it was argued.`, 280),
      favors: "neither",
    },
    {
      point: `The strength of ${w}'s account`,
      analysis: pad(`${w} offered specifics where ${l} offered confidence. Specifics weigh more in this Court.`, 280),
      favors: winner === "both_guilty" ? "neither" : favorW,
    },
    {
      point: flavor.lens,
      analysis: pad(
        winner === "both_guilty"
          ? `Measured by this Court's own standard, neither party covered themselves in glory.`
          : `Measured by this Court's own standard, ${l} fell short, and the Court noticed.`,
        280,
      ),
      favors: winner === "both_guilty" ? "neither" : favorW,
    },
  ];
  if (winner !== "both_guilty") {
    considerations.splice(2, 0, {
      point: `${l}'s best argument`,
      analysis: pad(`In fairness, ${l} raised a point the Court took seriously, before it collapsed under its own weight.`, 280),
      favors: favorL,
    });
  }

  return {
    outOfJurisdiction: false,
    jurisdictionNote: "",
    considerations,
    biasDisclosure: pad(flavor.bias, 260),
    winner,
    monologue: flavor.monologue(p, d).map((line) => clampText(line, 130)),
    headline: long ? clampText(`${w} Prevails in a Matter of Grave and Lasting Importance Forever`, 60) : headline,
    findingsOfFact: [
      pad(`The plaintiff, ${p}, testified that "${input.plaintiff.argument.slice(0, 60)}…", which the Court finds credible in tone if not in arithmetic.`, 240),
      pad(`The defendant, ${d}, countered that "${input.defendant.argument.slice(0, 60)}…", a position advanced with more confidence than evidence.`, 240),
      pad(`Neither party disputes that the matter of ${input.dispute.toLowerCase()} has caused a disturbance of the domestic peace.`, 240),
    ],
    conclusion: pad(
      winner === "both_guilty"
        ? `The Court finds that both parties have conducted themselves in a manner unbecoming of a shared household. ${flavor.tone(p, d)}`
        : flavor.tone(w, l),
      600,
    ),
    citedPrecedent: pad(flavor.precedent, 220),
    order: pad(
      winner === "both_guilty"
        ? `both parties shall apologize to one another simultaneously, with eye contact, for no fewer than five seconds`
        : `${l} shall acknowledge, aloud and without sarcasm, that ${w} was right`,
      400,
    ),
    sentence: pad(`${l} shall make ${w} a cup of tea or comparable beverage before sundown.`, 240),
    dissent: pad(flavor.dissent, 200),
  };
}
