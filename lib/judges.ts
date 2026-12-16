import { getJudgeAgent, JUDGE_AGENTS, type JudgeAgent, type JudgeId } from "./judgeAgents";

export { JUDGE_IDS, type JudgeId } from "./judgeAgents";

/** UI view of a judge. Each judge is fully defined as an agent in lib/judgeAgents. */
export type Judge = JudgeAgent;

export const JUDGES: Record<JudgeId, Judge> = JUDGE_AGENTS;

export function getJudge(id: JudgeId): Judge {
  return getJudgeAgent(id);
}
