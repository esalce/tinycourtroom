import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { planRateLimit, type Env } from "./serverConfig";

export const CASES_PER_HOUR = 10;

export interface RateLimiter {
  limit(key: string): Promise<{ success: boolean; reset: number }>;
}

/**
 * In-memory fallback for local development only. It does not hold across
 * serverless instances, so configure Upstash before any public launch.
 */
export function createMemoryLimiter(max = CASES_PER_HOUR, windowMs = 60 * 60 * 1000): RateLimiter {
  const hits = new Map<string, number[]>();
  return {
    async limit(key) {
      const now = Date.now();
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return { success: false, reset: recent[0] + windowMs };
      }
      recent.push(now);
      hits.set(key, recent);
      return { success: true, reset: now + windowMs };
    },
  };
}

let limiter: RateLimiter | null = null;

/**
 * The shared limiter when Upstash is configured, else the in-memory one.
 * The verdict route checks the configuration first (see serverConfig), so
 * this never runs for live production traffic without Upstash; if it does,
 * it throws rather than quietly falling back.
 */
export function getRateLimiter(env: Env = process.env): RateLimiter {
  if (limiter) return limiter;
  const plan = planRateLimit(env);
  if (plan.kind === "unavailable") {
    throw new Error(`Shared rate limit not configured (missing ${plan.missing.join(" and ")}).`);
  }
  if (plan.kind === "upstash") {
    const rl = new Ratelimit({
      redis: new Redis({ url: plan.url, token: plan.token }),
      limiter: Ratelimit.slidingWindow(CASES_PER_HOUR, "1 h"),
      prefix: "tinycourt",
    });
    limiter = { limit: (key) => rl.limit(key) };
  } else {
    if (plan.warning) console.warn(`[tinycourt] ${plan.warning}`);
    limiter = createMemoryLimiter();
  }
  return limiter;
}

export function clientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return headers.get("x-real-ip") ?? "anonymous";
}
