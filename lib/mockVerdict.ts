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

/** A short, quotable piece of text: cut at a word, with an ellipsis. */
function gist(text: string, max = 46): string {
  const first = text.trim().replace(/[.!?]+$/, "");
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), 20)).replace(/[,;:]$/, "") + "…";
}

const TIME = /\b(\d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|yesterday|tonight|morning|night|week|weeks|month|hour|hours|minutes?|o'clock|am|pm|before|after|first|last|again|every|always|never)\b/gi;
const PROMISE = /\b(promised|agreed|deal|told|asked|owe|owed|paid|bought|booked|spent)\b/gi;
/** Words that point to an expectation set before the fight, not just a grievance. */
const AGREEMENT = /\b(promised|promise|agreed|agreement|deal|rule|we said|we decided|told (me|you|him|her|them))\b/i;

/** How concrete a sentence is: numbers, times, promises and quotes beat adjectives. */
function specificity(sentence: string): number {
  return (sentence.match(TIME)?.length ?? 0) + 2 * (sentence.match(PROMISE)?.length ?? 0) + (/["'].+["']/.test(sentence) ? 1 : 0);
}

/** The most specific sentence of an argument, and the argument's overall score. */
function keyLine(argument: string): { line: string; score: number; promise: boolean } {
  const sentences = argument.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
  let best = sentences[0] ?? argument;
  for (const x of sentences) if (specificity(x) > specificity(best)) best = x;
  return {
    line: best,
    score: sentences.reduce((n, x) => n + specificity(x), 0),
    promise: AGREEMENT.test(best),
  };
}

export function mockModelVerdict(input: CaseInput): ModelVerdict {
  if (input.dispute.includes("[ooj]")) {
    return {
      outOfJurisdiction: true,
      jurisdictionNote:
        "This sounds like it might be more than a petty dispute, and you deserve real support. Please talk with someone you trust or a qualified professional.",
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
  const p = input.plaintiff.name;
  const d = input.defendant.name;
  const kp = keyLine(input.plaintiff.argument);
  const kd = keyLine(input.defendant.argument);
  // Decide from the filings: the more concrete account wins. A near tie is
  // shared fault; an exact tie goes against the plaintiff, who carries the burden.
  const h = hash(input.dispute + input.plaintiff.argument + input.defendant.argument);
  const gap = kp.score - kd.score;
  const winner: ModelVerdict["winner"] =
    gap > 0 ? "plaintiff" : gap < 0 ? "defendant" : h % 2 === 0 ? "both_guilty" : "defendant";
  const [w, l] = winner === "defendant" ? [d, p] : [p, d];
  const [kw, kl] = winner === "defendant" ? [kd, kp] : [kp, kd];
  const flavor = FLAVOR[input.judge];
  const pad = (s: string, n: number) => (long ? (s + " " + "Furthermore, the record is unambiguous on this point. ".repeat(8)).slice(0, n) : s);
  const q = (s: string, n: number) => `"${gist(s, n)}"`;

  const headline = clampText(
    winner === "both_guilty" ? "Both Parties Found Guilty as Charged" : `Court Sides With ${w}; ${l} Ordered to Reflect`,
    60,
  );

  const topic = input.dispute.toLowerCase().replace(/[.?!]+$/, "");
  const favorW = winner === "defendant" ? "defendant" : "plaintiff";
  const favorL = favorW === "plaintiff" ? "defendant" : "plaintiff";
  const shared = winner === "both_guilty";

  const keyFacts: ModelVerdict["keyFacts"] = shared
    ? [
        { fact: `${p}: ${q(kp.line, 140)}`, favors: "plaintiff", why: `A real grievance, stated plainly. But ${p}'s own account shows a part in how this started.` },
        { fact: `${d}: ${q(kd.line, 140)}`, favors: "defendant", why: `Just as real, and just as concrete. Neither account outweighs the other, so neither party can claim clean hands.` },
      ]
    : [
        {
          fact: `${w}: ${q(kw.line, 140)}`,
          favors: favorW,
          why: kw.promise
            ? `This points to an expectation that existed before the fight. ${l} never says it was not so.`
            : `Concrete and checkable. It tells the Court what actually happened, not just how ${w} feels about it.`,
        },
        {
          fact: `${l}: ${q(kl.line, 140)}`,
          favors: favorL,
          why: `${l}'s strongest detail. It explains ${l}'s view, but it does not answer the fact ${w} put forward.`,
        },
      ];

  const considerations: ModelVerdict["considerations"] = shared
    ? [
        {
          point: "What the dispute is really about",
          analysis: pad(`At bottom, this is a question of ${topic}. ${p} says ${q(kp.line, 90)}; ${d} says ${q(kd.line, 90)}. Both describe the same moment from opposite ends.`, 480),
          favors: "neither",
          weight: "minor",
        },
        {
          point: "Shared fault",
          analysis: pad(`Each side gave the Court a concrete grievance and each side's story contains its own part in the problem. The accounts are equally specific, so neither carries more weight, and the ordinary norm of fair dealing was broken in both directions.`, 480),
          favors: "neither",
          weight: "decisive",
        },
        {
          point: flavor.lens,
          analysis: pad(`Measured by this Court's own standard, neither party covered themselves in glory, and the Court will not pretend otherwise to spare anyone's feelings.`, 480),
          favors: "neither",
          weight: "minor",
        },
      ]
    : [
        {
          point: "What the dispute is really about",
          analysis: pad(`At bottom, this is a question of ${topic}. The Court looked past the volume to the facts each side actually offered.`, 480),
          favors: "neither",
          weight: "minor",
        },
        {
          point: kw.promise ? "An expectation set before the fight" : `The specifics in ${w}'s account`,
          analysis: pad(
            kw.promise
              ? `${w} points to an understanding that existed before this dispute: ${q(kw.line, 120)}. Prior agreements are the best evidence this Court has, and nothing ${l} wrote denies it was made.`
              : `${w} gave the Court something to hold: ${q(kw.line, 120)}. Under the ordinary norm that the more concrete account wins, that detail outweighs a general complaint, and ${l} does not dispute it.`,
            480,
          ),
          favors: favorW,
          weight: "decisive",
        },
        {
          point: `${l}'s best argument`,
          analysis: pad(`In fairness, ${l}'s strongest point is ${q(kl.line, 110)}. The Court takes it seriously, but it explains ${l}'s feelings rather than answering the fact that decides this case.`, 480),
          favors: favorL,
          weight: "significant",
        },
        {
          point: flavor.lens,
          analysis: pad(`Measured by this Court's own standard, ${l} fell short, and the Court noticed. This confirms the result; it did not decide it.`, 480),
          favors: favorW,
          weight: "minor",
        },
      ];

  const monologue = shared
    ? [
        `${p} tells me ${q(kp.line, 70)}. ${d} tells me ${q(kd.line, 70)}.`,
        `Both of those are concrete. Both are believable. And each of you leaves out your own part.`,
        `${p} has a point. So does ${d}. That is exactly the problem.`,
        `Each of you did the very thing you accuse the other of. Neither of you comes to this Court with clean paws.`,
        flavor.closer,
      ]
    : [
        `${p} tells me ${q(kp.line, 70)}. ${d} tells me ${q(kd.line, 70)}.`,
        `What decided it was this, from ${w}: ${q(kw.line, 110)}. ${kw.promise ? "That is an expectation set before the fight." : "That is a fact, not a feeling."}`,
        `${l}, your best point is ${q(kl.line, 80)}. Fair. But it does not answer what ${w} told me.`,
        flavor.why(w, l),
        flavor.closer,
      ];

  return {
    outOfJurisdiction: false,
    jurisdictionNote: "",
    question: clampText(`Whether, in the matter of ${topic}, either party broke a fair expectation of the other.`, 160),
    steelman: {
      plaintiff: pad(
        clampText(`${p}'s best case: ${q(input.plaintiff.argument, 170)}. ${winner === "plaintiff" ? "It carries, because it rests on specifics the defendant never disputes." : shared ? "Real, but it leaves out " + p + "'s own part." : "It is sincere, but it does not answer the fact that decided this case."}`, 400),
        400,
      ),
      defendant: pad(
        clampText(`${d}'s best case: ${q(input.defendant.argument, 170)}. ${winner === "defendant" ? "It carries, because it rests on specifics the plaintiff never disputes." : shared ? "Real, but it leaves out " + d + "'s own part." : "It is sincere, but it does not answer the fact that decided this case."}`, 400),
        400,
      ),
    },
    keyFacts,
    considerations,
    decidingFactor: pad(
      shared
        ? "The two accounts are equally concrete and each shows its own author's part in the problem, so fault is shared evenly."
        : `${w}'s point that ${q(kw.line, 120)} stands unanswered. ${l}'s best argument explains how ${l} felt, but it does not dispute that fact, and the burden of an unanswered fact falls on the one who leaves it unanswered.`,
      400,
    ),
    holding: pad(
      shared
        ? "Both parties lose: each acted unfairly, and neither may claim the high ground."
        : `${w} wins: ${w}'s specific account of what happened stands unanswered.`,
      260,
    ),
    biasDisclosure: pad(flavor.bias + " It did not decide this case; the facts did.", 260),
    winner,
    monologue: monologue.map((line) => clampText(line, 180)),
    headline: long ? clampText(`${w} Prevails in a Matter of Grave and Lasting Importance Forever`, 60) : headline,
    findingsOfFact: [
      pad(`The plaintiff, ${p}, testified that ${q(kp.line, 120)}.`, 240),
      pad(`The defendant, ${d}, testified that ${q(kd.line, 120)}.`, 240),
      pad(`Neither party disputes that the matter of ${topic} has caused a disturbance of the domestic peace.`, 240),
    ],
    conclusion: pad(
      shared
        ? `The Court finds that both parties have conducted themselves in a manner unbecoming of a shared household. ${flavor.tone(p, d)}`
        : flavor.tone(w, l),
      600,
    ),
    citedPrecedent: pad(flavor.precedent, 220),
    order: pad(
      shared
        ? `both parties shall apologize to one another simultaneously, with eye contact, for no fewer than five seconds`
        : `${l} shall acknowledge, aloud and without sarcasm, that ${w} was right`,
      400,
    ),
    sentence: pad(`${l} shall make ${w} a cup of tea or comparable beverage before sundown.`, 240),
    goingForward: pad("Next time, say the rule out loud before it matters, and agree on it then.", 240),
    dissent: pad(flavor.dissent, 200),
  };
}
