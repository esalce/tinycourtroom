import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { hostedPlatform, isPracticeMode, parseDailyCap, planRateLimit, type Env } from "./serverConfig";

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

/** Thrown when the shared limiter cannot give an answer. The handler fails closed on it. */
export class RateLimitUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RateLimitUnavailableError";
  }
}

/** How long to wait for Upstash before refusing the case. */
export const UPSTASH_TIMEOUT_MS = 5_000;

interface UpstashLike {
  limit(key: string): Promise<{ success: boolean; reset: number; reason?: string }>;
}

/**
 * Adapts an Upstash Ratelimit so an unanswered Redis fails closed.
 * Upstash's own timeout resolves `success: true, reason: "timeout"`, which
 * would let every request through while Redis is unreachable; this turns that
 * into an error instead. Errors from Redis itself are passed on as they are.
 */
export function failClosedUpstash(rl: UpstashLike): RateLimiter {
  return {
    async limit(key) {
      const res = await rl.limit(key);
      if (res.reason === "timeout") throw new RateLimitUnavailableError("The shared rate limit did not answer in time.");
      return { success: res.success, reset: res.reset };
    },
  };
}

export function createUpstashLimiter(
  url: string,
  token: string,
  opts: { timeoutMs?: number; retries?: number; daily?: number } = {},
): RateLimiter {
  const rl = new Ratelimit({
    redis: new Redis({ url, token, ...(opts.retries === undefined ? {} : { retry: { retries: opts.retries } }) }),
    // The daily cap counts every live case on the site in one fixed calendar-day (UTC) window.
    limiter: opts.daily ? Ratelimit.fixedWindow(opts.daily, "1 d") : Ratelimit.slidingWindow(CASES_PER_HOUR, "1 h"),
    prefix: opts.daily ? "tinycourt:daily" : "tinycourt",
    timeout: opts.timeoutMs ?? UPSTASH_TIMEOUT_MS,
  });
  return failClosedUpstash(rl);
}

/** The one key every live case is counted under for the daily cap. */
export const DAILY_KEY = "site";
const DAY_MS = 24 * 60 * 60 * 1000;
let daily: { cap: number; limiter: RateLimiter } | null = null;

/**
 * The site-wide daily limiter, or null when no cap applies (practice mode, or
 * a local run without TINYCOURT_DAILY_CAP). The configuration check runs first
 * and refuses live traffic that needs a cap and has none, or has an invalid one.
 * It uses the same store as the per-visitor limit, so it is shared across
 * instances wherever Upstash is configured.
 */
export function getDailyLimiter(env: Env = process.env): RateLimiter | null {
  if (isPracticeMode(env)) return null;
  const cap = parseDailyCap(env);
  if (cap === null) return null;
  if (cap === "invalid") throw new Error("The daily cap setting is invalid.");
  if (daily?.cap === cap) return daily.limiter;
  const plan = planRateLimit(env);
  if (plan.kind === "unavailable") {
    throw new Error(`Shared rate limit not configured (missing ${plan.missing.join(" and ")}).`);
  }
  const limiter =
    plan.kind === "upstash" ? createUpstashLimiter(plan.url, plan.token, { daily: cap }) : createMemoryLimiter(cap, DAY_MS);
  daily = { cap, limiter };
  return limiter;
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
    // Once Upstash is configured it is the only limiter: an outage fails
    // closed (see failClosedUpstash) and never falls back to memory.
    limiter = createUpstashLimiter(plan.url, plan.token);
  } else {
    if (plan.warning) console.warn(`[tinycourt] ${plan.warning}`);
    limiter = createMemoryLimiter();
  }
  return limiter;
}

/** The key for a visitor who sent no address. Used only off-platform (local runs). */
export const ANONYMOUS = "anonymous";

const first = (v: string | null) => v?.split(",")[0].trim() || null;

/**
 * The visitor's rate-limit key, or null on a hosted platform when no address
 * arrived (the handler refuses those rather than pooling them in one bucket).
 *
 * On Vercel, x-vercel-forwarded-for is read first, then x-forwarded-for, which
 * Vercel overwrites with the client address "to prevent IP spoofing"
 * (https://vercel.com/docs/headers/request-headers). x-real-ip is never read
 * there. Off-platform these headers come from the client, which is fine for a
 * local run.
 *
 * IPv6 addresses are keyed by their /64 network, because one household or
 * device usually holds a whole /64 and could otherwise rotate addresses.
 */
export function clientIp(headers: Headers, env: Env = process.env): string | null {
  const hosted = hostedPlatform(env) === "Vercel";
  // On Vercel only the two headers its docs say it sets against spoofing are
  // read. x-real-ip is documented only as "identical to x-forwarded-for", not
  // as overwritten, and if both trusted headers are missing the request did not
  // come through Vercel as expected: refuse it (null) rather than trust x-real-ip.
  const raw = hosted
    ? (first(headers.get("x-vercel-forwarded-for")) ?? first(headers.get("x-forwarded-for")))
    : (first(headers.get("x-forwarded-for")) ?? first(headers.get("x-real-ip")));
  if (!raw) return hosted ? null : ANONYMOUS;
  return rateLimitKey(raw);
}

/** IPv4 as is; IPv6 (and IPv4-mapped IPv6) reduced to its /64 prefix. */
export function rateLimitKey(addr: string): string {
  let a = addr.trim().toLowerCase();
  const bracket = /^\[([^\]]+)\](?::\d+)?$/.exec(a);
  if (bracket) a = bracket[1];
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(a)) a = a.slice(0, a.lastIndexOf(":"));
  a = a.replace(/%.*$/, ""); // zone id
  if (!a.includes(":")) return a;
  const mapped = /^[0:]*:ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(a);
  if (mapped) return mapped[1];
  const groups = expandIpv6(a);
  return groups ? `${groups.slice(0, 4).join(":")}::/64` : a;
}

function expandIpv6(a: string): string[] | null {
  const parts = a.split("::");
  if (parts.length > 2) return null;
  const head = parts[0] ? parts[0].split(":") : [];
  const tail = parts.length === 2 && parts[1] ? parts[1].split(":") : [];
  if (tail.length && /\./.test(tail[tail.length - 1])) tail.splice(-1, 1, "0", "0"); // embedded IPv4: not in the /64
  const missing = 8 - head.length - tail.length;
  if (parts.length === 1 ? missing !== 0 : missing < 0) return null;
  const all = [...head, ...Array(Math.max(0, missing)).fill("0"), ...tail];
  if (!all.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return all.map((g) => g.replace(/^0+(?=.)/, ""));
}
