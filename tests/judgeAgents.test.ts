import { describe, expect, it } from "vitest";
import { JUDGE_AGENTS, JUDGE_IDS, buildAgentSystemPrompt, getJudgeAgent } from "@/lib/judgeAgents";
import { COURT_PREMISE, LENGTH_LIMITS, MONOLOGUE_RULES, RULES_OF_CONDUCT, RULES_OF_REASONING } from "@/lib/judgeAgents/charter";
import { JUDGES, getJudge } from "@/lib/judges";
import { buildSystemPrompt } from "@/lib/prompt";
import type { CaseInput } from "@/lib/schema";

const agents = JUDGE_IDS.map((id) => JUDGE_AGENTS[id]);

describe("judge agents", () => {
  it("has exactly one agent per judge id, keyed by its own id", () => {
    expect(Object.keys(JUDGE_AGENTS).sort()).toEqual([...JUDGE_IDS].sort());
    for (const id of JUDGE_IDS) {
      expect(JUDGE_AGENTS[id].id).toBe(id);
      expect(getJudgeAgent(id)).toBe(JUDGE_AGENTS[id]);
      expect(getJudge(id)).toBe(JUDGE_AGENTS[id]);
      expect(JUDGES[id]).toBe(JUDGE_AGENTS[id]);
    }
  });

  it.each(agents.map((a) => [a.id, a] as const))("%s has a complete persona", (_id, a) => {
    for (const field of ["name", "species", "role", "blurb", "personality", "voice", "deliberationStyle", "catchphrase"] as const) {
      expect(a[field].trim().length, field).toBeGreaterThan(0);
    }
    expect(a.houseRules.length).toBeGreaterThanOrEqual(2);
    expect(a.biases.length).toBeGreaterThanOrEqual(2);
    for (const r of [...a.houseRules, ...a.biases]) expect(r.trim().length).toBeGreaterThan(0);
  });

  it("judges have distinct names, roles and catchphrases", () => {
    for (const field of ["name", "role", "catchphrase"] as const) {
      expect(new Set(agents.map((a) => a[field])).size, field).toBe(agents.length);
    }
  });

  it("the shared charter is not empty", () => {
    expect(RULES_OF_REASONING.length).toBeGreaterThanOrEqual(3);
    expect(RULES_OF_CONDUCT.length).toBeGreaterThanOrEqual(3);
  });
});

describe("grounding rule", () => {
  const grounding = RULES_OF_CONDUCT.filter((r) => r.includes("attribute each one to its source"));

  it("there is exactly one grounding rule, and it covers findings of fact and key facts", () => {
    expect(grounding).toHaveLength(1);
    const rule = grounding[0];
    expect(rule.startsWith("In findings of fact and key facts, report")).toBe(true);
    expect(rule).toContain("only what the parties stated or plainly admitted");
    expect(rule).toContain("the dispute as filed");
    expect(rule).toContain("Do not present disputed claims as established.");
    expect(rule).toMatch(/Do not invent events, timing, motives, or agreements/);
    expect(rule).toMatch(/label any inference as such and keep it out of the findings of fact and key facts/);
  });

  it.each(JUDGE_IDS)("%s: the judge's prompt carries the grounding rule", (id) => {
    expect(buildAgentSystemPrompt(getJudgeAgent(id))).toContain(grounding[0]);
  });

  it("the length limits ask for attribution in findings and key facts", () => {
    expect(LENGTH_LIMITS).toMatch(/findingsOfFact:.*attributed to a party or to the dispute as filed/);
    expect(LENGTH_LIMITS).toMatch(/keyFacts:.*attributed to the party who wrote it/);
  });
});

describe("buildAgentSystemPrompt", () => {
  it.each(agents.map((a) => [a.id, a] as const))("%s: includes its own identity and the shared charter", (_id, a) => {
    const prompt = buildAgentSystemPrompt(a);
    expect(prompt).toContain(a.name);
    expect(prompt).toContain(a.role);
    expect(prompt).toContain(a.personality);
    expect(prompt).toContain(a.voice);
    expect(prompt).toContain(a.deliberationStyle);
    expect(prompt).toContain(a.catchphrase);
    for (const rule of a.houseRules) expect(prompt).toContain(rule);
    for (const bias of a.biases) expect(prompt).toContain(bias);
    for (const rule of RULES_OF_REASONING) expect(prompt).toContain(rule);
    for (const rule of RULES_OF_CONDUCT) expect(prompt).toContain(rule);
    expect(prompt).toContain(COURT_PREMISE);
    expect(prompt).toContain(MONOLOGUE_RULES);
    expect(prompt).toContain(LENGTH_LIMITS);
    expect(prompt).toContain("biasDisclosure");
  });

  it.each(agents.map((a) => [a.id, a] as const))("%s: does not leak another judge's persona", (_id, a) => {
    const prompt = buildAgentSystemPrompt(a);
    for (const other of agents) {
      if (other.id === a.id) continue;
      expect(prompt).not.toContain(other.name);
      expect(prompt).not.toContain(other.catchphrase);
      expect(prompt).not.toContain(other.role);
      for (const rule of other.houseRules) expect(prompt).not.toContain(rule);
      for (const bias of other.biases) expect(prompt).not.toContain(bias);
    }
  });
});

describe("buildSystemPrompt", () => {
  const base: Omit<CaseInput, "judge"> = {
    dispute: "Who ate the last dumpling",
    plaintiff: { name: "Eddie", argument: "I paid for the dumplings and was saving the last one." },
    defendant: { name: "Sam", argument: "It sat unclaimed for forty minutes in a shared fridge." },
  };

  it.each([...JUDGE_IDS])("routes %s to its own agent prompt", (judge) => {
    const prompt = buildSystemPrompt({ ...base, judge });
    expect(prompt).toBe(buildAgentSystemPrompt(getJudgeAgent(judge)));
    expect(prompt).toContain(JUDGE_AGENTS[judge].name);
  });

  it("gives each judge a different prompt and keeps the case text out of it", () => {
    const prompts = JUDGE_IDS.map((judge) => buildSystemPrompt({ ...base, judge }));
    expect(new Set(prompts).size).toBe(JUDGE_IDS.length);
    for (const p of prompts) expect(p).not.toContain(base.plaintiff.argument);
  });
});

describe("parties are named, not gendered", () => {
  const pronounRule = RULES_OF_CONDUCT.filter((r) => r.includes("Never infer gender or pronouns from a name"));

  it("there is exactly one pronoun rule, and it says what to do instead", () => {
    expect(pronounRule).toHaveLength(1);
    expect(pronounRule[0].startsWith("Refer to each party by name, or as \"they\" and \"them\".")).toBe(true);
    expect(pronounRule[0]).toContain("only if that party states them in the filings");
  });

  it.each(JUDGE_IDS)("%s: the judge's prompt carries the pronoun rule", (id) => {
    expect(buildAgentSystemPrompt(getJudgeAgent(id))).toContain(pronounRule[0]);
  });

  it("no judge's house rules model a generic 'he'", () => {
    for (const id of JUDGE_IDS) {
      for (const rule of [...getJudgeAgent(id).houseRules, ...getJudgeAgent(id).biases]) {
        expect(rule, `${id}: ${rule}`).not.toMatch(/\b(he|she) who\b/i);
      }
    }
  });
});

describe("one party's claims are attributed in the reasoning", () => {
  const rule = RULES_OF_CONDUCT.filter((r) => r.includes("relies on something only one party said"));

  it("there is exactly one rule, and it covers every reasoning field and the monologue", () => {
    expect(rule).toHaveLength(1);
    for (const field of ["the holding", "the steelman", "a consideration", "the deciding factor", "the monologue"]) {
      expect(rule[0]).toContain(field);
    }
    expect(rule[0]).toContain("say whose claim it is");
    expect(rule[0]).toContain("whether the other side disputed it");
    expect(rule[0]).toContain("a disputed one is a claim, not a fact");
  });

  it.each(JUDGE_IDS)("%s: the judge's prompt carries the rule", (id) => {
    expect(buildAgentSystemPrompt(getJudgeAgent(id))).toContain(rule[0]);
  });

  it("the monologue rules ask who said the deciding fact", () => {
    expect(MONOLOGUE_RULES).toContain("quoting the filings where you can and saying who said it");
  });
});
