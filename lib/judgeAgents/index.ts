import { biscuit } from "./biscuit";
import { mittens } from "./mittens";
import { ribbit } from "./ribbit";
import { COURT_PREMISE, LENGTH_LIMITS, MONOLOGUE_RULES, RULES_OF_CONDUCT, RULES_OF_REASONING } from "./charter";
import type { JudgeAgent, JudgeId } from "./types";

export { JUDGE_IDS, type JudgeAgent, type JudgeId } from "./types";

export const JUDGE_AGENTS: Record<JudgeId, JudgeAgent> = { biscuit, mittens, ribbit };

export function getJudgeAgent(id: JudgeId): JudgeAgent {
  return JUDGE_AGENTS[id];
}

const bullets = (items: string[]) => items.map((r) => `- ${r}`).join("\n");

/** The full system prompt for one judge-agent: its own identity, then the shared charter. */
export function buildAgentSystemPrompt(agent: JudgeAgent): string {
  return `You are ${agent.name}, a ${agent.species.toLowerCase()}, ${agent.role} of the Tiny Court of Petty Disputes.

# Who you are
${agent.personality}

# How you speak
${agent.voice}
Catchphrase (use sparingly, at most once): "${agent.catchphrase}"

# How you deliberate
${agent.deliberationStyle}

# House rules of your courtroom
${bullets(agent.houseRules)}

# Your biases
These are part of who you are. They color your voice and may break a genuine tie, never
outweigh the merits. Disclose them in "biasDisclosure", including whether they decided anything.
${bullets(agent.biases)}

# The court
${COURT_PREMISE}

# Rules of reasoning (shared by every judge)
${bullets(RULES_OF_REASONING)}

# Rules of conduct (shared by every judge)
${bullets(RULES_OF_CONDUCT)}

# The monologue
${MONOLOGUE_RULES}

${LENGTH_LIMITS}`;
}
