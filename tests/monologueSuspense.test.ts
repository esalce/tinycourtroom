import { describe, expect, it } from "vitest";
import { fallbackLine, revealsOutcome } from "@/lib/outcome";
import { finalizeVerdict, ModelVerdictSchema, WINNERS, type CaseInput, type ModelVerdict } from "@/lib/schema";
import { mockModelVerdict } from "@/lib/mockVerdict";
import { MONOLOGUE_RULES } from "@/lib/judgeAgents/charter";
import { JUDGE_IDS } from "@/lib/judges";

const MIRA_THEO = { plaintiff: "Mira", defendant: "Theo" };
const INPUT: CaseInput = {
  dispute: "Who ate the last dumpling",
  plaintiff: { name: "Mira", argument: "I labeled the dumpling and saved it for after my shower." },
  defendant: { name: "Theo", argument: "It sat unclaimed for forty minutes in a shared fridge." },
  judge: "biscuit",
};
const SHARED: CaseInput = {
  ...INPUT,
  plaintiff: { name: "Mira", argument: "Honestly it is rude and I am upset about it." },
  defendant: { name: "Theo", argument: "Honestly it is rude and I am upset about it too." },
};
const base = (): ModelVerdict => mockModelVerdict(INPUT);

describe("the judge is told to keep the verdict for the reveal", () => {
  it("the monologue rules build the case without naming a side", () => {
    expect(MONOLOGUE_RULES).toContain("must not\ngive it away");
    expect(MONOLOGUE_RULES).toContain("Give each side its due: name the best point of each, evenly.");
    expect(MONOLOGUE_RULES).toContain("Pose the question the Court must answer, without answering it.");
    expect(MONOLOGUE_RULES).toContain("Never say or hint who wins");
    expect(MONOLOGUE_RULES).not.toMatch(/who you side with and why|losing side/);
  });

  it("the schema's monologue description says the same", () => {
    const d = ModelVerdictSchema.shape.monologue.description ?? "";
    expect(d).toContain("Do not reveal or hint at the outcome");
    expect(d).toContain("the question the Court must answer");
    expect(d).not.toMatch(/who you side with and exactly why|losing side/);
  });
});

describe("revealsOutcome", () => {
  it.each([
    "I side with Mira.",
    "The Pond sides with Theo, who kept to the custom.",
    "The Court rules for Mira on the dumpling.",
    "This Court finds in favor of the plaintiff.",
    "Judgment for Theo, plainly.",
    "Mira wins this one.",
    "On these facts, Theo prevails.",
    "Theo, your best point falls short.",
    "Both of you fell short of a fair standard.",
    "Theo is at fault, and Mira knows it.",
    "Neither of you is blameless.",
    "Mira is right about the label.",
    "The scales tip in Theo's favor.",
    "Theo is innocent of dumpling theft.",
    "Theo is guilty of hunger.",
  ])("catches a line that takes a side: %s", (line) => {
    expect(revealsOutcome(line, MIRA_THEO)).toBe(true);
  });

  it.each([
    'Mira tells me "I labeled the dumpling." Theo tells me "It sat unclaimed for forty minutes."',
    "Both of those are concrete, and each of you has a real point.",
    "Mira's best point is the label. Theo's best point is the forty minutes.",
    "So the question is whether a label outlasts a shower.",
    "And so, the Court finds…",
  ])("keeps a line that builds the case: %s", (line) => {
    expect(revealsOutcome(line, MIRA_THEO)).toBe(false);
  });

  it("reads party names as names, not as words that take a side", () => {
    const parties = { plaintiff: "Innocent Smith", defendant: "Win Prevails" };
    expect(revealsOutcome("Innocent Smith says the fridge was full.", parties)).toBe(false);
    expect(revealsOutcome("Win Prevails says it sat there an hour.", parties)).toBe(false);
  });

  // Known limit, pinned so it is not mistaken for coverage: a hint without the
  // usual words gets through. The judge's instructions are the main defence.
  it("does not catch every hint", () => {
    expect(revealsOutcome("Mira, that dumpling is yours.", MIRA_THEO)).toBe(false);
  });
});

describe("finalizing the spoken lines", () => {
  it.each(WINNERS)("drops lines that give a %s verdict away and keeps the rest in order", (winner) => {
    const monologue = [
      "Mira labeled it; Theo says it sat out for forty minutes.",
      "I side with Mira.",
      "Theo, your best point falls short.",
      "So the question is whether a label outlasts a shower.",
      "And so, the Court finds…",
    ];
    const v = finalizeVerdict({ ...base(), winner, monologue });
    expect(v.monologue).toEqual([
      "Mira labeled it; Theo says it sat out for forty minutes.",
      "So the question is whether a label outlasts a shower.",
      "And so, the Court finds…",
    ]);
  });

  it.each(WINNERS)("falls back to the same neutral lead-in for %s when every line gives it away", (winner) => {
    const v = finalizeVerdict({ ...base(), winner, monologue: ["I side with Theo.", "Mira wins."] });
    expect(v.monologue).toEqual(["And so, the Court finds…"]);
    expect(fallbackLine(winner)).toBe("And so, the Court finds…");
    expect(revealsOutcome(v.monologue[0], MIRA_THEO)).toBe(false);
  });
});

describe("practice mode", () => {
  it.each(JUDGE_IDS)("%s speaks the same build-up whoever wins, and none of it takes a side", (judge) => {
    const shapes = new Map<string, string>();
    const inputs = [INPUT, SHARED].flatMap((c) =>
      Array.from({ length: 12 }, (_, i) => ({ ...c, judge, dispute: `Who ate the last dumpling ${i}` }) as CaseInput),
    );
    for (const c of inputs) {
      const raw = mockModelVerdict(c);
      for (const line of raw.monologue) expect(revealsOutcome(line, MIRA_THEO), line).toBe(false);
      // Only the quoted filings and the topic differ between cases; the rest is the same whoever wins.
      const shape = raw.monologue.map((l) => l.replace(/"[^"]*"/g, "Q").replace(/matter of .*?, a fair/, "matter of T, a fair"));
      shapes.set(raw.winner, JSON.stringify(shape));
    }
    expect(shapes.size).toBeGreaterThanOrEqual(2);
    expect(new Set(shapes.values()).size).toBe(1);
  });
});
