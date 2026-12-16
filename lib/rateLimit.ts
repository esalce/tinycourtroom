import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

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
let warned = false;

export function getRateLimiter(): RateLimiter {
  if (limiter) return limiter;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    const rl = new Ratelimit({
      redis: new Redis({ url, token }),
      limiter: Ratelimit.slidingWindow(CASES_PER_HOUR, "1 h"),
      prefix: "tinycourt",
    });
    limiter = { limit: (key) => rl.limit(key) };
  } else {
    if (!warned && process.env.NODE_ENV === "production") {
      console.warn(
        "[tinycourt] UPSTASH_REDIS_REST_URL/TOKEN not set: using a per-instance in-memory rate limit.",
      );
      warned = true;
    }
    limiter = createMemoryLimiter();
  }
  return limiter;
}

export function clientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return headers.get("x-real-ip") ?? "anonymous";
}
