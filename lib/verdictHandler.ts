import { CaseInputSchema, type ApiErrorBody, type ApiErrorCode, type CaseInput, type Verdict } from "./schema";
import { DAILY_KEY, clientIp, type RateLimiter } from "./rateLimit";
import { CLOSED_MESSAGE, classifyError } from "./verdictService";
import type { ConfigProblem } from "./serverConfig";

export interface VerdictDeps {
  limiter: RateLimiter;
  getVerdict: (input: CaseInput) => Promise<Verdict>;
  /** Runs before the rate limit, so a misconfigured server never uses up a visitor's slots. */
  checkConfig?: () => ConfigProblem | null;
  /** The site-wide daily cap, checked after the visitor's own limit; null when none applies. */
  dailyLimiter?: () => RateLimiter | null;
  /** Closes this instance for a while after a spend-limit error, before any quota is used. */
  closure?: CourtClosure;
  /** Reads the visitor's key; null means no address arrived on a hosted platform. */
  clientKey?: (headers: Headers) => string | null;
}

export const HOURLY_LIMIT_MESSAGE = "The court has heard enough cases from you this hour.";
export const DAILY_CAP_MESSAGE = "The court has heard all the cases it can for today.";
/** How long one instance stays closed after the Claude API reports a spend limit. */
export const CLOSURE_MS = 15 * 60 * 1000;

export interface CourtClosure {
  /** Milliseconds until it reopens, or 0 when open. */
  remaining(now?: number): number;
  close(now?: number): void;
}

/**
 * Per-instance memory of a spend-limit error. Other instances still find out
 * for themselves (one failed case each), but this one stops sending requests
 * that cannot succeed, and stops charging visitors' hourly slots for them.
 */
export function createCourtClosure(ms = CLOSURE_MS): CourtClosure {
  let until = 0;
  return {
    remaining: (now = Date.now()) => Math.max(0, until - now),
    close: (now = Date.now()) => {
      until = now + ms;
    },
  };
}

const retryAfter = (ms: number) => String(Math.max(1, Math.ceil(ms / 1000)));
const BUSY = "The court is very busy right now. Please try again shortly.";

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

  const closedFor = deps.closure?.remaining() ?? 0;
  if (closedFor > 0) {
    return errorResponse("unavailable", CLOSED_MESSAGE, 503, { "Retry-After": retryAfter(closedFor) });
  }

  const key = (deps.clientKey ?? ((h) => clientIp(h)))(req.headers);
  if (key === null) {
    // Hosted, yet no client address: refuse rather than pool unknown visitors in one shared bucket.
    console.error("[tinycourt] no client address on a hosted request; refusing the case.");
    return errorResponse("upstream", BUSY, 503);
  }

  let success: boolean;
  let reset: number;
  try {
    ({ success, reset } = await deps.limiter.limit(key));
  } catch (err) {
    // Fail closed: no verdict without a working rate limit. Log only the error
    // type: a network error's message can carry the Redis host.
    console.error(`[tinycourt] rate limiter failed (${err instanceof Error ? err.name : typeof err}); refusing the case.`);
    return errorResponse("upstream", BUSY, 503);
  }
  if (!success) {
    return errorResponse(
      "rate_limited",
      HOURLY_LIMIT_MESSAGE,
      429,
      { "Retry-After": retryAfter(reset - Date.now()) },
    );
  }

  try {
    const daily = deps.dailyLimiter?.() ?? null;
    if (daily) {
      const day = await daily.limit(DAILY_KEY);
      if (!day.success) {
        return errorResponse("unavailable", DAILY_CAP_MESSAGE, 503, { "Retry-After": retryAfter(day.reset - Date.now()) });
      }
    }
  } catch (err) {
    console.error(`[tinycourt] daily cap failed (${err instanceof Error ? err.name : typeof err}); refusing the case.`);
    return errorResponse("upstream", BUSY, 503);
  }

  try {
    const verdict = await deps.getVerdict(parsed.data);
    return Response.json({ verdict }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const e = classifyError(err);
    // Only a spend limit or cap is classed "unavailable": stop trying on this instance for a while.
    if (e.code === "unavailable") deps.closure?.close();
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
