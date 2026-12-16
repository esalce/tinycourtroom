import { createCourtClosure, handleVerdictRequest } from "@/lib/verdictHandler";
import { getDailyLimiter, getRateLimiter } from "@/lib/rateLimit";
import { createConfigCheck, isPracticeMode } from "@/lib/serverConfig";
import { getClient, mockVerdict, requestVerdict } from "@/lib/verdictService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// One 50 s attempt at the Claude API (REQUEST_TIMEOUT_MS) plus overhead.
export const maxDuration = 60;

const checkConfig = createConfigCheck(() => process.env, (message) => console.error(message));
// Created on first use, after the configuration check has passed.
const limiter = { limit: (key: string) => getRateLimiter().limit(key) };
// Per instance: after a spend-limit error, refuse early instead of charging visitors' slots.
const closure = createCourtClosure();

export async function POST(req: Request) {
  return handleVerdictRequest(req, {
    checkConfig,
    limiter,
    dailyLimiter: () => getDailyLimiter(),
    closure,
    getVerdict: (input) => (isPracticeMode(process.env) ? mockVerdict(input) : requestVerdict(input, getClient())),
  });
}
