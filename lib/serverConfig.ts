/**
 * Server configuration checks for the verdict API. Pure functions of the
 * environment, so every combination can be tested without a server.
 *
 * Rules:
 * - Practice mode (MOCK_VERDICT=true) needs nothing and spends nothing, so it
 *   may always use the in-memory rate limit.
 * - Live verdicts need ANTHROPIC_API_KEY.
 * - Live verdicts in production need the shared (Upstash) rate limit, with
 *   URL and token set as one pair: UPSTASH_REDIS_REST_* or Vercel's
 *   KV_REST_API_* (never mixed; the read-only token is not used). Missing or partial settings fail closed, unless
 *   TINYCOURT_ALLOW_MEMORY_RATE_LIMIT=true opts in to the per-instance
 *   memory limit (for a private `next start` on your own machine).
 * - The opt-in is ignored on a hosted platform (Vercel sets VERCEL on every
 *   deployment, preview or production), so copying it into hosted settings
 *   cannot bypass the shared limit. Hosted live traffic needs Upstash, and
 *   counts as production even if NODE_ENV is set to something else.
 *
 * Messages and logs name variables, never their values.
 */

export type Env = Record<string, string | undefined>;

export const UPSTASH_VARS = ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"] as const;
/** The names Vercel's Upstash (KV) integration sets. The read-only token is never used. */
export const KV_VARS = ["KV_REST_API_URL", "KV_REST_API_TOKEN"] as const;
/** A URL and token are only used together from the same pair, never mixed. The first complete pair wins. */
export const REDIS_PAIRS = [UPSTASH_VARS, KV_VARS] as const;
const NEEDS = `${UPSTASH_VARS.join(" and ")}, or ${KV_VARS.join(" and ")}`;
export const MEMORY_OPT_IN = "TINYCOURT_ALLOW_MEMORY_RATE_LIMIT";

const isSet = (v: string | undefined) => typeof v === "string" && v.trim() !== "";

export function isPracticeMode(env: Env): boolean {
  return env.MOCK_VERDICT === "true";
}

/** The hosting platform this server runs on, or null for your own machine. */
export function hostedPlatform(env: Env): string | null {
  return isSet(env.VERCEL) ? "Vercel" : null;
}

/** The memory opt-in counts only off-platform, and only as exactly "true". */
export function memoryOptInAccepted(env: Env): boolean {
  return env[MEMORY_OPT_IN] === "true" && hostedPlatform(env) === null;
}

export type RateLimitPlan =
  | { kind: "upstash"; url: string; token: string }
  /** `warning` is logged once when set. */
  | { kind: "memory"; warning: string | null }
  /** `optInIgnored` names the platform when the memory opt-in was set but refused there. */
  | { kind: "unavailable"; missing: string[]; optInIgnored: string | null };

export function planRateLimit(env: Env): RateLimitPlan {
  const complete = REDIS_PAIRS.find((pair) => pair.every((name) => isSet(env[name])));
  if (complete) {
    const [urlVar, tokenVar] = complete;
    return { kind: "upstash", url: env[urlVar]!.trim(), token: env[tokenVar]!.trim() };
  }
  // Report against the pair that was started, so a half-set pair names what it lacks.
  const pair = REDIS_PAIRS.find((p) => p.some((name) => isSet(env[name]))) ?? UPSTASH_VARS;
  const missing = pair.filter((name) => !isSet(env[name]));
  // A hosted deployment is treated as production whatever NODE_ENV says, so a
  // NODE_ENV override in the platform's settings cannot relax the shared limit.
  const production = env.NODE_ENV === "production" || hostedPlatform(env) !== null;
  const live = !isPracticeMode(env);
  if (production && live && !memoryOptInAccepted(env)) {
    const platform = hostedPlatform(env);
    return { kind: "unavailable", missing, optInIgnored: env[MEMORY_OPT_IN] === "true" ? platform : null };
  }

  const partial = missing.length < pair.length;
  const setName = pair.find((name) => !missing.includes(name));
  const warning = partial
    ? `${missing.join(" and ")} is not set, so ${setName} is ignored: using a per-instance in-memory rate limit.`
    : production
      ? `No shared rate limit is set (${NEEDS}): using a per-instance in-memory rate limit.`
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
        (plan.optInIgnored
          ? `${MEMORY_OPT_IN} is ignored on ${plan.optInIgnored}: hosted live traffic needs ${NEEDS}; or set MOCK_VERDICT=true for practice mode.`
          : hostedPlatform(env)
            ? `Hosted live traffic needs ${NEEDS}; or set MOCK_VERDICT=true for practice mode.`
            : `Set ${NEEDS}; or set ${MEMORY_OPT_IN}=true for a private run on your own machine.`),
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
