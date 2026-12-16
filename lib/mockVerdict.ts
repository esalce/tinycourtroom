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
    /** Why the winner wins, in this judge's voice. */
    why: (w: string, l: string) => string;
    /** The line that leads into the gavel. */
    closer: string;
    lens: string;
  }
> = {
  biscuit: {
    precedent:
      "Treat v. Crumb (Tiny Ct. 1994), holding that a snack left unattended remains beloved but not abandoned",
    dissent: "I would have shared. — Juror No. 2, a bunny",
    bias: "I admit I lean toward whoever shares snacks, and I could smell crumbs on this case from the bench.",
    lens: "Kindness shown",
    why: (w, l) => `I side with ${w}. ${w} was specific and ${l} was not; kindness matters to me, but specifics settle it.`,
    closer: "Everyone is a good boy. And so, with great love, the Court finds…",
    tone: (w, l) =>
      `The Court, having been briefly distracted by the mention of snacks, finds that ${w} acted from the heart while ${l} acted from the stomach.`,
  },
  mittens: {
    precedent:
      "Nap v. Disturbance (Tiny Ct. 2011), holding that no matter is urgent enough to wake the bench",
    dissent: "Both of them should be in the yard. — Juror No. 5, a pig",
    bias: "I favor whoever made less noise. Neither of you qualifies, but one of you came closer.",
    lens: "Volume of fuss",
    why: (w, l) => `I side with ${w}. ${w} gave me facts; ${l} gave me volume. Facts win, which is why I am still awake.`,
    closer: "I would like to resume my nap. The Court finds…",
    tone: (w, l) =>
      `The Court has reviewed the filings with mounting fatigue. ${w} is marginally less tiresome than ${l}, which is the only finding this Court is prepared to make with any enthusiasm.`,
  },
  ribbit: {
    precedent:
      "In re the Great Lily Pad Partition (Pond Ct. 1802), holding that he who croaks first croaks rightly",
    dissent: "Precedent is a pond, and I would swim elsewhere. — Juror No. 3, a duck",
    bias: "I confess a reverence for whoever honored the old ways, and a deep suspicion of anything with a battery.",
    lens: "Fidelity to custom",
    why: (w, l) => `The Pond sides with ${w}, who kept to the custom as it was understood. ${l} changed the rules midstream.`,
    closer: "The waters have stilled. And so, the Court finds…",
    tone: (w, l) =>
      `Since time immemorial the customs of the Pond have favored the diligent over the opportunistic, and so it is here: ${w} upheld tradition, while ${l} sought to unmake it.`,
  },
};

/** A short, quotable piece of an argument: its first clause, cut at a word. */
function gist(text: string, max = 46): string {
  const first = text.trim().split(/(?<=[.!?])\s/)[0].replace(/[.!?]+$/, "");
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), 20)).replace(/[,;:]$/, "") + "…";
}

/** The bench speech: grounded in the filings, names the side and the reason. */
function buildMonologue(input: CaseInput, winner: ModelVerdict["winner"], flavor: (typeof FLAVOR)[JudgeId]): string[] {
  const p = input.plaintiff.name;
  const d = input.defendant.name;
  // Leave room for both names on the first line.
  const room = Math.max(24, Math.min(46, Math.floor((146 - p.length - d.length - 18) / 2)));
  const gp = gist(input.plaintiff.argument, room);
  const gd = gist(input.defendant.argument, room);
  const lines = [`${p} says "${gp}". ${d} says "${gd}".`];
  if (winner === "both_guilty") {
    lines.push(`${p} has a point. So does ${d}. That is exactly the problem.`);
    lines.push(`Each of you did the very thing you accuse the other of. Neither of you comes to this Court with clean paws.`);
  } else {
    const [w, l] = winner === "plaintiff" ? [p, d] : [d, p];
    const gl = winner === "plaintiff" ? gd : gp;
    lines.push(`${l}, your best point is "${gl}". Fair. But it rests on a rule ${w} never agreed to.`);
    lines.push(flavor.why(w, l));
  }
  lines.push(flavor.closer);
  return lines;
}

export function mockModelVerdict(input: CaseInput): ModelVerdict {
  if (input.dispute.includes("[ooj]")) {
    return {
      outOfJurisdiction: true,
      jurisdictionNote:
        "This sounds like it might be more than a petty dispute, and you deserve real support. Please talk with someone you trust or a qualified professional.",
      question: "",
      steelman: { plaintiff: "", defendant: "" },
      considerations: [],
      decidingFactor: "",
      biasDisclosure: "",
      winner: "both_guilty",
      holding: "",
      monologue: [],
      headline: "",
      findingsOfFact: [],
      conclusion: "",
      citedPrecedent: "",
      order: "",
      sentence: "",
      goingForward: "",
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

  const topic = input.dispute.toLowerCase().replace(/[.?!]+$/, "");
  const favorW = winner === "defendant" ? "defendant" : "plaintiff";
  const favorL = favorW === "plaintiff" ? "defendant" : "plaintiff";
  const considerations: ModelVerdict["considerations"] = [
    {
      point: "What the dispute is really about",
      analysis: pad(`At bottom, this is a question of ${topic}, and nothing grander, however grandly it was argued.`, 280),
      favors: "neither",
      weight: "minor",
    },
    winner === "both_guilty"
      ? {
          point: "Shared fault",
          analysis: pad(`Each side broke the same basic expectation of fair dealing. Neither account is cleaner than the other, so neither can claim the high ground.`, 280),
          favors: "neither",
          weight: "decisive",
        }
      : {
          point: `The strength of ${w}'s account`,
          analysis: pad(`${w} offered specifics where ${l} offered confidence. Under the ordinary norm that the more concrete account wins, specifics weigh more.`, 280),
          favors: favorW,
          weight: "decisive",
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
      weight: "significant",
    },
  ];
  if (winner !== "both_guilty") {
    considerations.splice(2, 0, {
      point: `${l}'s best argument`,
      analysis: pad(`In fairness, ${l} raised a point the Court took seriously, but it rests on an expectation ${w} never agreed to.`, 280),
      favors: favorL,
      weight: "significant",
    });
  }

  return {
    outOfJurisdiction: false,
    jurisdictionNote: "",
    question: clampText(`Whether, in the matter of ${topic}, either party broke a fair expectation of the other.`, 160),
    steelman: {
      plaintiff: pad(clampText(`${p} argues, fairly, that "${input.plaintiff.argument}"`, 200), 260),
      defendant: pad(clampText(`${d} answers, fairly, that "${input.defendant.argument}"`, 200), 260),
    },
    considerations,
    decidingFactor: pad(
      winner === "both_guilty"
        ? "Each party broke the same basic expectation of the other, so fault is shared evenly."
        : `${w}'s account is the more specific one, and nothing in ${l}'s story shows an agreement to the contrary.`,
      260,
    ),
    holding: pad(
      winner === "both_guilty"
        ? "Both parties lose: each acted unfairly, and neither may claim the high ground."
        : `${w} wins: the more specific, better-supported account carries the day.`,
      220,
    ),
    biasDisclosure: pad(flavor.bias, 260),
    winner,
    monologue: buildMonologue(input, winner, flavor).map((line) => clampText(line, 150)),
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
    goingForward: pad("Next time, say the rule out loud before it matters, and agree on it then.", 240),
    dissent: pad(flavor.dissent, 200),
  };
}
