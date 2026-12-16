import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLOSURE_MS,
  DAILY_CAP_MESSAGE,
  createCourtClosure,
  handleVerdictRequest,
  type VerdictDeps,
} from "@/lib/verdictHandler";
import { ANONYMOUS, DAILY_KEY, clientIp, createMemoryLimiter, rateLimitKey, type RateLimiter } from "@/lib/rateLimit";
import {
  DAILY_CAP_MAX,
  DAILY_CAP_VAR,
  checkServerConfig,
  dailyCapRequired,
  parseDailyCap,
  type Env,
} from "@/lib/serverConfig";
import { CLOSED_MESSAGE, finalizeOrThrow } from "@/lib/verdictService";
import { mockModelVerdict } from "@/lib/mockVerdict";
import type { CaseInput } from "@/lib/schema";

const input: CaseInput = {
  dispute: "Who ate the last dumpling",
  plaintiff: { name: "Eddie", argument: "I paid for the dumplings and was saving the last one." },
  defendant: { name: "Sam", argument: "It sat unclaimed for forty minutes in a shared fridge." },
  judge: "ribbit",
};
const verdict = finalizeOrThrow(mockModelVerdict(input));

const KEY = "sk-ant-api03-SECRET";
const URL = "https://secret-host.upstash.io";
const TOKEN = "SECRET-TOKEN";
const vercelLive = (over: Env = {}): Env => ({
  NODE_ENV: "production",
  VERCEL: "1",
  VERCEL_ENV: "production",
  ANTHROPIC_API_KEY: KEY,
  KV_REST_API_URL: URL,
  KV_REST_API_TOKEN: TOKEN,
  ...over,
});

function post(headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/verdict", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(input),
  });
}

/** Each request from its own address unless a key is given, so only the daily cap can refuse it. */
let n = 0;
const fresh = () => ({ "x-forwarded-for": `10.0.0.${++n}` });

function deps(over: Partial<VerdictDeps> = {}): VerdictDeps {
  return {
    limiter: createMemoryLimiter(10, 60_000),
    getVerdict: vi.fn(async () => verdict),
    clientKey: (h) => clientIp(h, {}),
    ...over,
  };
}

const spendError = () =>
  Anthropic.APIError.generate(
    400,
    {
      type: "error",
      error: { type: "invalid_request_error", message: "You have reached your specified workspace API usage limits. You will regain access on 2027-01-01 at 00:00 UTC." },
    },
    undefined,
    new Headers(),
  );

let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe(`${DAILY_CAP_VAR}: configuration`, () => {
  it.each([
    [undefined, null],
    ["", null],
    ["  ", null],
    ["40", 40],
    [" 12 ", 12],
    ["1", 1],
    [String(DAILY_CAP_MAX), DAILY_CAP_MAX],
    ["0", "invalid"],
    [String(DAILY_CAP_MAX + 1), "invalid"],
    ["-5", "invalid"],
    ["12.5", "invalid"],
    ["1e3", "invalid"],
    ["ten", "invalid"],
  ])("parses %j as %j", (raw, expected) => {
    expect(parseDailyCap({ [DAILY_CAP_VAR]: raw })).toBe(expected);
  });

  it("is required for hosted live traffic, previews included, whatever NODE_ENV says", () => {
    expect(dailyCapRequired(vercelLive())).toBe(true);
    expect(dailyCapRequired(vercelLive({ VERCEL_ENV: "preview" }))).toBe(true);
    expect(dailyCapRequired(vercelLive({ NODE_ENV: "development" }))).toBe(true);
    expect(dailyCapRequired(vercelLive({ TINYCOURT_ALLOW_MEMORY_RATE_LIMIT: "true" }))).toBe(true);
  });

  it("is not required for practice mode or local development", () => {
    expect(dailyCapRequired(vercelLive({ MOCK_VERDICT: "true" }))).toBe(false);
    expect(dailyCapRequired({ NODE_ENV: "development", ANTHROPIC_API_KEY: KEY })).toBe(false);
    expect(dailyCapRequired({ NODE_ENV: "production", ANTHROPIC_API_KEY: KEY, TINYCOURT_ALLOW_MEMORY_RATE_LIMIT: "true" })).toBe(false);
  });

  it("refuses hosted live verdicts without a cap, naming the variable but no values", () => {
    const problem = checkServerConfig(vercelLive())!;
    expect(problem).toMatchObject({ code: "misconfigured", status: 503 });
    expect(problem.message).toBe("The court is closed until its daily limit is set up.");
    expect(problem.log).toContain(`${DAILY_CAP_VAR} is not set`);
    for (const secret of [KEY, URL, TOKEN]) expect(problem.log + problem.message).not.toContain(secret);
    expect(checkServerConfig(vercelLive({ [DAILY_CAP_VAR]: "25" }))).toBeNull();
  });

  it("refuses an invalid cap everywhere live traffic runs, and ignores it in practice mode", () => {
    expect(checkServerConfig(vercelLive({ [DAILY_CAP_VAR]: "lots" }))?.log).toContain("must be a whole number");
    expect(checkServerConfig({ NODE_ENV: "development", ANTHROPIC_API_KEY: KEY, [DAILY_CAP_VAR]: "0" })?.status).toBe(503);
    expect(checkServerConfig(vercelLive({ MOCK_VERDICT: "true", [DAILY_CAP_VAR]: "lots" }))).toBeNull();
  });

  it("the shared rate-limit problem is still reported first", () => {
    const env = vercelLive({ KV_REST_API_URL: undefined, KV_REST_API_TOKEN: undefined });
    expect(checkServerConfig(env)?.log).toContain("shared rate limit is not configured");
  });
});

describe("getDailyLimiter", () => {
  const load = async () => {
    vi.resetModules();
    return (await import("@/lib/rateLimit")).getDailyLimiter;
  };

  it("applies no cap in practice mode or without a cap set locally", async () => {
    const getDailyLimiter = await load();
    expect(getDailyLimiter({ MOCK_VERDICT: "true", [DAILY_CAP_VAR]: "3" })).toBeNull();
    expect(getDailyLimiter({ NODE_ENV: "development", ANTHROPIC_API_KEY: KEY })).toBeNull();
  });

  it("counts every case under one key and refuses the one past the cap", async () => {
    const getDailyLimiter = await load();
    const env: Env = { NODE_ENV: "development", ANTHROPIC_API_KEY: KEY, [DAILY_CAP_VAR]: "2" };
    const daily = getDailyLimiter(env)!;
    expect(getDailyLimiter(env)).toBe(daily);
    const results = [];
    for (let i = 0; i < 3; i++) results.push((await daily.limit(DAILY_KEY)).success);
    expect(results).toEqual([true, true, false]);
  });

  it("throws on an invalid cap, which the handler turns into a refusal", async () => {
    const getDailyLimiter = await load();
    expect(() => getDailyLimiter({ NODE_ENV: "development", ANTHROPIC_API_KEY: KEY, [DAILY_CAP_VAR]: "x" })).toThrow();
  });
});

describe("handler: the daily cap", () => {
  it("refuses the case past the cap with 503, a Retry-After, and no API call", async () => {
    const getVerdict = vi.fn(async () => verdict);
    const daily = createMemoryLimiter(2, 24 * 60 * 60 * 1000);
    const d = deps({ getVerdict, dailyLimiter: () => daily });
    expect((await handleVerdictRequest(post(fresh()), d)).status).toBe(200);
    expect((await handleVerdictRequest(post(fresh()), d)).status).toBe(200);
    const res = await handleVerdictRequest(post(fresh()), d);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: { code: "unavailable", message: DAILY_CAP_MESSAGE } });
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(getVerdict).toHaveBeenCalledTimes(2);
  });

  it("counts failed cases too: each attempt that reaches the API uses one", async () => {
    const daily = createMemoryLimiter(2, 24 * 60 * 60 * 1000);
    const getVerdict = vi.fn(async () => {
      throw new Error("boom");
    });
    const d = deps({ getVerdict, dailyLimiter: () => daily });
    expect((await handleVerdictRequest(post(fresh()), d)).status).toBe(500);
    expect((await handleVerdictRequest(post(fresh()), d)).status).toBe(500);
    expect((await handleVerdictRequest(post(fresh()), d)).status).toBe(503);
    expect(getVerdict).toHaveBeenCalledTimes(2);
  });

  it("is not charged for cases the visitor's own limit refuses", async () => {
    const limit = vi.fn(createMemoryLimiter(5, 1000).limit);
    const d = deps({ limiter: createMemoryLimiter(1, 60_000), dailyLimiter: () => ({ limit }) });
    const same = { "x-forwarded-for": "10.9.9.9" };
    expect((await handleVerdictRequest(post(same), d)).status).toBe(200);
    expect((await handleVerdictRequest(post(same), d)).status).toBe(429);
    expect(limit).toHaveBeenCalledTimes(1);
  });

  it("fails closed when the daily counter cannot answer, logging no details", async () => {
    const getVerdict = vi.fn(async () => verdict);
    const broken: RateLimiter = {
      limit: async () => {
        throw new Error(`connect ECONNREFUSED ${URL}`);
      },
    };
    const res = await handleVerdictRequest(post(fresh()), deps({ getVerdict, dailyLimiter: () => broken }));
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("upstream");
    expect(getVerdict).not.toHaveBeenCalled();
    expect(errors.mock.calls.flat().join(" ")).not.toContain(URL);
  });

  it("fails closed when the daily limiter cannot be built", async () => {
    const getVerdict = vi.fn(async () => verdict);
    const res = await handleVerdictRequest(
      post(fresh()),
      deps({
        getVerdict,
        dailyLimiter: () => {
          throw new Error("bad cap");
        },
      }),
    );
    expect(res.status).toBe(503);
    expect(getVerdict).not.toHaveBeenCalled();
  });
});

describe("handler: closing after a spend limit", () => {
  it("closes this instance after a spend-limit error, before any quota is used", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-01T12:00:00Z") });
    let fail = true;
    const getVerdict = vi.fn(async () => {
      if (fail) throw spendError();
      return verdict;
    });
    const limit = vi.fn(createMemoryLimiter(10, 60 * 60 * 1000).limit);
    const d = deps({ getVerdict, limiter: { limit }, closure: createCourtClosure() });

    const first = await handleVerdictRequest(post(fresh()), d);
    expect(first.status).toBe(503);
    expect(limit).toHaveBeenCalledTimes(1);

    for (let i = 0; i < 3; i++) {
      const res = await handleVerdictRequest(post(fresh()), d);
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: { code: "unavailable", message: CLOSED_MESSAGE } });
      expect(Number(res.headers.get("Retry-After"))).toBe(CLOSURE_MS / 1000);
    }
    expect(limit).toHaveBeenCalledTimes(1);
    expect(getVerdict).toHaveBeenCalledTimes(1);

    // It reopens on its own; the next case tries the API again.
    fail = false;
    vi.setSystemTime(Date.now() + CLOSURE_MS + 1);
    expect((await handleVerdictRequest(post(fresh()), d)).status).toBe(200);
  });

  it.each([
    ["an ordinary error", () => new Error("boom")],
    ["an unrelated 400", () => Anthropic.APIError.generate(400, { type: "error", error: { type: "invalid_request_error", message: "max_tokens: too large" } }, undefined, new Headers())],
    ["a rate-limit 429", () => Anthropic.APIError.generate(429, { type: "error", error: { type: "rate_limit_error", message: "slow down" } }, undefined, new Headers())],
  ])("does not close for %s", async (_name, make) => {
    const getVerdict = vi.fn(async () => {
      throw make();
    });
    const closure = createCourtClosure();
    const d = deps({ getVerdict, closure });
    await handleVerdictRequest(post(fresh()), d);
    expect(closure.remaining()).toBe(0);
    await handleVerdictRequest(post(fresh()), d);
    expect(getVerdict).toHaveBeenCalledTimes(2);
  });
});

describe("visitor keys", () => {
  const vercel: Env = { VERCEL: "1" };

  it("on Vercel, reads Vercel's own header first", () => {
    const h = new Headers({ "x-vercel-forwarded-for": "203.0.113.7", "x-forwarded-for": "198.51.100.1", "x-real-ip": "198.51.100.2" });
    expect(clientIp(h, vercel)).toBe("203.0.113.7");
  });

  it("on Vercel, falls back to x-forwarded-for, which Vercel overwrites", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" }), vercel)).toBe("198.51.100.1");
  });

  it("on Vercel, never trusts x-real-ip: alone it is refused, and it never outranks the trusted headers", () => {
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }), vercel)).toBeNull();
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2", "x-forwarded-for": "203.0.113.5" }), vercel)).toBe("203.0.113.5");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2", "x-vercel-forwarded-for": "203.0.113.6" }), vercel)).toBe("203.0.113.6");
  });

  it("on Vercel, a request with only x-real-ip is refused by the handler before any quota is used", async () => {
    const limit = vi.fn(createMemoryLimiter(10, 1000).limit);
    const getVerdict = vi.fn(async () => verdict);
    const res = await handleVerdictRequest(
      post({ "x-real-ip": "198.51.100.2" }),
      deps({ limiter: { limit }, getVerdict, clientKey: (h) => clientIp(h, vercel) }),
    );
    expect(res.status).toBe(503);
    expect(limit).not.toHaveBeenCalled();
    expect(getVerdict).not.toHaveBeenCalled();
  });

  it("off Vercel (local runs), x-real-ip is still read after x-forwarded-for", () => {
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }), {})).toBe("198.51.100.2");
  });

  it("off Vercel, ignores x-vercel-forwarded-for", () => {
    const h = new Headers({ "x-vercel-forwarded-for": "203.0.113.7", "x-forwarded-for": "198.51.100.1" });
    expect(clientIp(h, {})).toBe("198.51.100.1");
  });

  it("refuses to pool address-less hosted requests; local runs still share one key", () => {
    expect(clientIp(new Headers(), vercel)).toBeNull();
    expect(clientIp(new Headers({ "x-forwarded-for": " , " }), vercel)).toBeNull();
    expect(clientIp(new Headers(), {})).toBe(ANONYMOUS);
  });

  it.each([
    ["203.0.113.7", "203.0.113.7"],
    ["203.0.113.7:51234", "203.0.113.7"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
    ["2001:db8:abcd:12:1:2:3:4", "2001:db8:abcd:12::/64"],
    ["2001:DB8:ABCD:0012::ffff", "2001:db8:abcd:12::/64"],
    ["[2001:db8:abcd:12::1]:443", "2001:db8:abcd:12::/64"],
    ["fe80::1%eth0", "fe80:0:0:0::/64"],
  ])("keys %s as %s", (addr, key) => {
    expect(rateLimitKey(addr)).toBe(key);
  });

  it("one /64 shares an allowance however many addresses it uses", async () => {
    const d = deps({ limiter: createMemoryLimiter(2, 60_000), clientKey: (h) => clientIp(h, vercel) });
    const statuses = [];
    for (const suffix of ["1", "2", "3"]) {
      statuses.push((await handleVerdictRequest(post({ "x-vercel-forwarded-for": `2001:db8:abcd:12::${suffix}` }), d)).status);
    }
    expect(statuses).toEqual([200, 200, 429]);
  });

  it("the handler refuses a hosted request with no address before using any quota", async () => {
    const limit = vi.fn(createMemoryLimiter(10, 1000).limit);
    const getVerdict = vi.fn(async () => verdict);
    const res = await handleVerdictRequest(post(), deps({ limiter: { limit }, getVerdict, clientKey: (h) => clientIp(h, vercel) }));
    expect(res.status).toBe(503);
    expect(limit).not.toHaveBeenCalled();
    expect(getVerdict).not.toHaveBeenCalled();
  });
});

describe("the real route fails closed, with no live calls", () => {
  // Both services point at a closed local port: nothing leaves this machine.
  const DEAD = "http://127.0.0.1:9";
  const stub = (env: Env) => {
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v ?? "");
  };
  afterEach(() => vi.unstubAllEnvs());

  const callRoute = async () => {
    vi.resetModules();
    const { POST } = await import("@/app/api/verdict/route");
    return POST(post({ "x-vercel-forwarded-for": "203.0.113.9" }));
  };

  it("refuses when the shared store is unreachable", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    stub(vercelLive({ KV_REST_API_URL: DEAD, ANTHROPIC_BASE_URL: DEAD, [DAILY_CAP_VAR]: "5", ANTHROPIC_MODEL: "" }));
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const res = await callRoute();
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("upstream");
    // Only the store was tried; the Claude API was never reached.
    for (const [target] of fetchSpy.mock.calls) expect(String(target)).not.toContain("/v1/messages");
    expect(errors.mock.calls.flat().join(" ")).toMatch(/rate limiter failed/);
  }, 20_000);

  it("refuses without touching the network when the daily cap is missing", async () => {
    stub(vercelLive({ KV_REST_API_URL: DEAD, ANTHROPIC_BASE_URL: DEAD }));
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const res = await callRoute();
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("misconfigured");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
