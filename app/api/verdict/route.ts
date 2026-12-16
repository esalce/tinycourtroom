import { handleVerdictRequest } from "@/lib/verdictHandler";
import { getRateLimiter } from "@/lib/rateLimit";
import { getClient, isMockMode, mockVerdict, requestVerdict } from "@/lib/verdictService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Two 20s attempts plus overhead.
export const maxDuration = 60;

export async function POST(req: Request) {
  return handleVerdictRequest(req, {
    limiter: getRateLimiter(),
    getVerdict: (input) => (isMockMode() ? mockVerdict(input) : requestVerdict(input, getClient())),
  });
}
