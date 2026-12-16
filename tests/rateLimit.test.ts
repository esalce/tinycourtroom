import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RateLimitUnavailableError,
  createMemoryLimiter,
  createUpstashLimiter,
  failClosedUpstash,
} from "@/lib/rateLimit";
import { handleVerdictRequest, type VerdictDeps } from "@/lib/verdictHandler";
import { mockModelVerdict } from "@/lib/mockVerdict";
import { finalizeVerdict, type CaseInput } from "@/lib/schema";

const input: CaseInput = {
  dispute: "Replying k to a long text",
  plaintiff: { name: "Lena", argument: "I sent four paragraphs about a podcast and got k." },
  defendant: { name: "Dani", argument: "I was driving and replied at a red light to show I read it." },
  judge: "biscuit",
};
const post = () =>
  new Request("http://localhost/api/verdict", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7" },
    body: JSON.stringify(input),
  });
const verdictDeps = (limiter: VerdictDeps["limiter"]) => ({
  limiter,
  getVerdict: vi.fn(async () => finalizeVerdict(mockModelVerdict(input))),
});

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("failClosedUpstash", () => {
  it("turns Upstash's timeout pass-through into an error", async () => {
    // This is what @upstash/ratelimit resolves when Redis does not answer in time.
    const rl = { limit: async () => ({ success: true, reset: 0, reason: "timeout" }) };
    await expect(failClosedUpstash(rl).limit("ip")).rejects.toBeInstanceOf(RateLimitUnavailableError);
  });

  it("passes real allow and deny answers through", async () => {
    const allow = failClosedUpstash({ limit: async () => ({ success: true, reset: 5 }) });
    const deny = failClosedUpstash({ limit: async () => ({ success: false, reset: 9, reason: "cacheBlock" }) });
    expect(await allow.limit("ip")).toEqual({ success: true, reset: 5 });
    expect(await deny.limit("ip")).toEqual({ success: false, reset: 9 });
  });

  it("passes Redis errors on", async () => {
    const rl = {
      limit: async (): Promise<{ success: boolean; reset: number }> => {
        throw new Error("fetch failed");
      },
    };
    await expect(failClosedUpstash(rl).limit("ip")).rejects.toThrow("fetch failed");
  });
});

describe("an unreachable Upstash, with the real client", () => {
  let hanging: Server;
  let failing: Server;
  let closedPort: number;
  const url = (s: Server) => `http://127.0.0.1:${(s.address() as AddressInfo).port}`;

  beforeAll(async () => {
    // Accepts the connection and never answers.
    hanging = createServer(() => {});
    // Answers every command with an Upstash-style error.
    failing = createServer((_req, res) => {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "ERR service unavailable" }));
    });
    await Promise.all([hanging, failing].map((s) => new Promise<void>((r) => s.listen(0, "127.0.0.1", r))));
    const probe = createServer();
    await new Promise<void>((r) => probe.listen(0, "127.0.0.1", r));
    closedPort = (probe.address() as AddressInfo).port;
    await new Promise((r) => probe.close(r));
  });
  afterAll(() => {
    hanging.closeAllConnections();
    hanging.close();
    failing.close();
  });

  it("a Redis that never answers fails closed at the timeout, instead of letting the case through", async () => {
    const limiter = createUpstashLimiter(url(hanging), "token", { timeoutMs: 300 });
    const started = Date.now();
    await expect(limiter.limit("ip")).rejects.toBeInstanceOf(RateLimitUnavailableError);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it("a Redis that refuses connections fails closed", async () => {
    const limiter = createUpstashLimiter(`http://127.0.0.1:${closedPort}`, "token", { timeoutMs: 3_000, retries: 0 });
    await expect(limiter.limit("ip")).rejects.toThrow();
  });

  it("a Redis that answers with errors fails closed", async () => {
    const limiter = createUpstashLimiter(url(failing), "token", { timeoutMs: 3_000, retries: 0 });
    await expect(limiter.limit("ip")).rejects.toThrow();
  });

  it.each([
    ["never answers", () => createUpstashLimiter(url(hanging), "token", { timeoutMs: 300 })],
    ["refuses connections", () => createUpstashLimiter(`http://127.0.0.1:${closedPort}`, "token", { retries: 0 })],
    ["answers with errors", () => createUpstashLimiter(url(failing), "token", { retries: 0 })],
  ])("through the verdict handler, a Redis that %s -> 503 and no verdict", async (_label, make) => {
    const d = verdictDeps(make());
    const res = await handleVerdictRequest(post(), d);
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("upstream");
    expect(d.getVerdict).not.toHaveBeenCalled();
  });

  it("the KV_REST_API_* names from Vercel's integration reach the real Upstash client", async () => {
    vi.resetModules();
    const { getRateLimiter } = await import("@/lib/rateLimit");
    const limiter = getRateLimiter({
      NODE_ENV: "production",
      VERCEL: "1",
      VERCEL_ENV: "production",
      ANTHROPIC_API_KEY: "k",
      KV_REST_API_URL: url(hanging),
      KV_REST_API_TOKEN: "token",
    });
    await expect(limiter.limit("ip")).rejects.toThrow(/did not answer in time/);
  }, 15_000);

  it("with Upstash configured, an outage never falls back to the memory limit, even with the opt-in set", async () => {
    vi.resetModules();
    const { getRateLimiter } = await import("@/lib/rateLimit");
    const limiter = getRateLimiter({
      NODE_ENV: "production",
      ANTHROPIC_API_KEY: "k",
      UPSTASH_REDIS_REST_URL: url(hanging),
      UPSTASH_REDIS_REST_TOKEN: "token",
      TINYCOURT_ALLOW_MEMORY_RATE_LIMIT: "true",
    });
    // A memory limiter would allow this at once; the real one waits for Redis, then refuses.
    await expect(limiter.limit("ip")).rejects.toThrow(/did not answer in time/);
    expect(await createMemoryLimiter().limit("ip")).toMatchObject({ success: true });
  }, 15_000);
});
