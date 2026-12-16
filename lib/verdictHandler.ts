import { CaseInputSchema, type ApiErrorBody, type ApiErrorCode, type CaseInput, type Verdict } from "./schema";
import { clientIp, type RateLimiter } from "./rateLimit";
import { classifyError } from "./verdictService";
import type { ConfigProblem } from "./serverConfig";

export interface VerdictDeps {
  limiter: RateLimiter;
  getVerdict: (input: CaseInput) => Promise<Verdict>;
  /** Runs before the rate limit, so a misconfigured server never uses up a visitor's slots. */
  checkConfig?: () => ConfigProblem | null;
}

function errorResponse(code: ApiErrorCode, message: string, status: number, headers?: HeadersInit) {
  const body: ApiErrorBody = { error: { code, message } };
  return Response.json(body, { status, headers });
}

/** Framework-free handler so the error paths can be tested without Next. */
export async function handleVerdictRequest(req: Request, deps: VerdictDeps): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return errorResponse("invalid_input", "The filing could not be read.", 400);
  }

  const parsed = CaseInputSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? "The filing is incomplete.";
    return errorResponse("invalid_input", first, 400);
  }

  const problem = deps.checkConfig?.() ?? null;
  if (problem) return errorResponse(problem.code, problem.message, problem.status);

  let success: boolean;
  let reset: number;
  try {
    ({ success, reset } = await deps.limiter.limit(clientIp(req.headers)));
  } catch (err) {
    // Fail closed: no verdict without a working rate limit. Log only the error
    // type: a network error's message can carry the Redis host.
    console.error(`[tinycourt] rate limiter failed (${err instanceof Error ? err.name : typeof err}); refusing the case.`);
    return errorResponse("upstream", "The court is very busy right now. Please try again shortly.", 503);
  }
  if (!success) {
    const retryAfter = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
    return errorResponse(
      "rate_limited",
      "The court has heard enough cases from you this hour. Please come back later.",
      429,
      { "Retry-After": String(retryAfter) },
    );
  }

  try {
    const verdict = await deps.getVerdict(parsed.data);
    return Response.json({ verdict }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const e = classifyError(err);
    // Log fixed codes only: never the raw error, which can carry API text or the filings.
    if (e.status >= 500 && e.code !== "timeout") {
      console.error(
        `[tinycourt] verdict failed: code=${e.code} status=${e.status} diag=${e.diagnostic}` +
          (e.requestId ? ` request_id=${e.requestId}` : ""),
      );
    }
    return errorResponse(e.code, e.message, e.status);
  }
}
