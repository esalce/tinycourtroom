/**
 * Server configuration checks for the verdict API. Pure functions of the
 * environment, so every combination can be tested without a server.
 *
 * Rules:
 * - Practice mode (MOCK_VERDICT=true) needs nothing and spends nothing, so it
 *   may always use the in-memory rate limit.
 * - Live verdicts need ANTHROPIC_API_KEY.
 * - Live verdicts in production need the shared (Upstash) rate limit, with
 *   both variables set. Missing or partial settings fail closed, unless
 *   TINYCOURT_ALLOW_MEMORY_RATE_LIMIT=true opts in to the per-instance
 *   memory limit (for a private `next start` on your own machine).
 *
 * Messages and logs name variables, never their values.
 */

export type Env = Record<string, string | undefined>;

export const UPSTASH_VARS = ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"] as const;
export const MEMORY_OPT_IN = "TINYCOURT_ALLOW_MEMORY_RATE_LIMIT";

const isSet = (v: string | undefined) => typeof v === "string" && v.trim() !== "";

export function isPracticeMode(env: Env): boolean {
  return env.MOCK_VERDICT === "true";
}

export type RateLimitPlan =
  | { kind: "upstash"; url: string; token: string }
  /** `warning` is logged once when set. */
  | { kind: "memory"; warning: string | null }
  | { kind: "unavailable"; missing: string[] };

export function planRateLimit(env: Env): RateLimitPlan {
  const missing = UPSTASH_VARS.filter((name) => !isSet(env[name]));
  if (missing.length === 0) {
    return { kind: "upstash", url: env.UPSTASH_REDIS_REST_URL!.trim(), token: env.UPSTASH_REDIS_REST_TOKEN!.trim() };
  }
  const production = env.NODE_ENV === "production";
  const live = !isPracticeMode(env);
  if (production && live && env[MEMORY_OPT_IN] !== "true") return { kind: "unavailable", missing };

  const partial = missing.length < UPSTASH_VARS.length;
  const setName = UPSTASH_VARS.find((name) => !missing.includes(name));
  const warning = partial
    ? `${missing.join(" and ")} is not set, so ${setName} is ignored: using a per-instance in-memory rate limit.`
    : production
      ? `${UPSTASH_VARS.join(" and ")} are not set: using a per-instance in-memory rate limit.`
      : null;
  return { kind: "memory", warning };
}

export interface ConfigProblem {
  code: "misconfigured";
  status: number;
  /** Shown to visitors. */
  message: string;
  /** Written to the server log. */
  log: string;
}

/** Why live verdicts cannot be served right now, or null when they can. */
export function checkServerConfig(env: Env): ConfigProblem | null {
  if (isPracticeMode(env)) return null;
  if (!isSet(env.ANTHROPIC_API_KEY)) {
    return {
      code: "misconfigured",
      status: 500,
      message: "The court has no clerk on duty (API key missing).",
      log: "ANTHROPIC_API_KEY is not set: live verdicts are disabled. Set it, or set MOCK_VERDICT=true for practice mode.",
    };
  }
  const plan = planRateLimit(env);
  if (plan.kind === "unavailable") {
    return {
      code: "misconfigured",
      status: 503,
      message: "The court is closed until its rate limit is set up.",
      log:
        `Refusing live verdicts in production: the shared rate limit is not configured (missing ${plan.missing.join(" and ")}). ` +
        `Set both ${UPSTASH_VARS.join(" and ")}, or set ${MEMORY_OPT_IN}=true for a private run.`,
    };
  }
  return null;
}

/** A per-request check that logs each distinct problem once per server instance. */
export function createConfigCheck(readEnv: () => Env, log: (message: string) => void) {
  const logged = new Set<string>();
  return (): ConfigProblem | null => {
    const problem = checkServerConfig(readEnv());
    if (problem && !logged.has(problem.log)) {
      logged.add(problem.log);
      log(`[tinycourt] ${problem.log}`);
    }
    return problem;
  };
}
