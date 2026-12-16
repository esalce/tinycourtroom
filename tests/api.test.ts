import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { handleVerdictRequest, type VerdictDeps } from "@/lib/verdictHandler";
import {
  DEFAULT_MODEL,
  VerdictError,
  classifyError,
  getClient,
  mockVerdict,
  requestVerdict,
  type VerdictClient,
} from "@/lib/verdictService";
import { CASES_PER_HOUR, clientIp, createMemoryLimiter, getRateLimiter, type RateLimiter } from "@/lib/rateLimit";
import { checkServerConfig, type Env } from "@/lib/serverConfig";
import { mockModelVerdict } from "@/lib/mockVerdict";
import { JUDGE_IDS } from "@/lib/judges";
import { revealsOutcome } from "@/lib/outcome";
import { VERDICT_LIMITS, VerdictSchema, WEIGHTS, finalizeVerdict, type CaseInput, type ModelVerdict, type Verdict } from "@/lib/schema";

const input: CaseInput = {
  dispute: "Who ate the last dumpling",
  plaintiff: { name: "Eddie", argument: "I paid for the dumplings and was saving the last one." },
  defendant: { name: "Sam", argument: "It sat unclaimed for forty minutes in a shared fridge." },
  judge: "ribbit",
};

const modelVerdict: ModelVerdict = {
  outOfJurisdiction: false,
  jurisdictionNote: "",
  question: "Whether a dumpling left unclaimed for forty minutes in a shared fridge is fair game.",
  steelman: {
    plaintiff: "Eddie paid for the dumplings, so the last one was his to save.",
    defendant: "Food left unclaimed in a shared fridge for forty minutes is reasonably presumed abandoned.",
  },
  keyFacts: [
    { fact: 'Sam: "It sat unclaimed for forty minutes in a shared fridge."', favors: "defendant", why: "Forty minutes in a shared fridge is a long time to leave food unmarked." },
    { fact: 'Eddie: "I paid for the dumplings."', favors: "plaintiff", why: "Paying for it gives Eddie a real claim, but not a label." },
  ],
  considerations: [
    {
      point: "The Doctrine of First Claim",
      analysis: "Eddie paid, but never claimed the dumpling aloud.",
      favors: "defendant",
      weight: "decisive",
    },
    {
      point: "Forty minutes unclaimed",
      analysis: "By the customs of the Pond, forty minutes is abandonment.",
      favors: "defendant",
      weight: "significant",
    },
  ],
  decidingFactor: "Eddie never said the dumpling was his.",
  biasDisclosure: "I revere whoever honored the old ways of the shared fridge.",
  winner: "defendant",
  holding: "Sam wins: an unclaimed dumpling in a shared fridge is fair game.",
  monologue: ["The Pond has weighed the dumpling.", "And so, the Court finds..."],
  headline: "Pond Sides With Sam",
  findingsOfFact: ["One.", "Two.", "Three."],
  conclusion: "Forty minutes is an eternity in the Pond.",
  citedPrecedent: "Lily v. Pad (Pond Ct. 1802)",
  order: "IT IS HEREBY ORDERED that Eddie label his food",
  sentence: "Eddie shall buy a marker.",
  goingForward: "Label food you mean to save.",
  dissent: "Dumplings are sacred. — Juror No. 3, a duck",
};

const verdict: Verdict = {
  ...modelVerdict,
  order: "Eddie label his food",
};

const allow: RateLimiter = { limit: async () => ({ success: true, reset: Date.now() + 1000 }) };

function deps(over: Partial<VerdictDeps> = {}): VerdictDeps {
  return { limiter: allow, getVerdict: vi.fn(async () => verdict), ...over };
}

function post(body: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/verdict", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("handleVerdictRequest", () => {
  it("malformed JSON -> 400 invalid_input", async () => {
    const d = deps();
    const res = await handleVerdictRequest(post("{not json"), d);
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_input");
    expect(d.getVerdict).not.toHaveBeenCalled();
  });

  it("schema-invalid body -> 400 with the first validation message", async () => {
    const d = deps();
    const res = await handleVerdictRequest(post(JSON.stringify({ ...input, dispute: "abc" })), d);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("invalid_input");
    expect(body.error.message).toBe("Describe the dispute in at least 5 characters.");
    expect(d.getVerdict).not.toHaveBeenCalled();
  });

  it("an empty object -> 400 invalid_input", async () => {
    const res = await handleVerdictRequest(post("{}"), deps());
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("invalid_input");
    expect(typeof body.error.message).toBe("string");
  });

  it("rate limited -> 429 rate_limited with Retry-After", async () => {
    const limit = vi.fn(async () => ({ success: false, reset: Date.now() + 30_000 }));
    const d = deps({ limiter: { limit } });
    const res = await handleVerdictRequest(post(JSON.stringify(input), { "x-forwarded-for": "1.2.3.4, 5.6.7.8" }), d);
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("rate_limited");
    const retry = Number(res.headers.get("Retry-After"));
    expect(retry).toBeGreaterThanOrEqual(29);
    expect(retry).toBeLessThanOrEqual(30);
    expect(limit).toHaveBeenCalledWith("1.2.3.4");
    expect(d.getVerdict).not.toHaveBeenCalled();
  });

  it("Retry-After is at least 1 even when reset is in the past", async () => {
    const d = deps({ limiter: { limit: async () => ({ success: false, reset: Date.now() - 5000 }) } });
    const res = await handleVerdictRequest(post(JSON.stringify(input)), d);
    expect(res.headers.get("Retry-After")).toBe("1");
  });

  it.each([
    ["refused", 502],
    ["truncated", 502],
    ["bad_output", 502],
    ["timeout", 504],
    ["misconfigured", 500],
    ["upstream", 503],
  ] as const)("VerdictError %s passes through with status %i", async (code, status) => {
    const d = deps({
      getVerdict: async () => {
        throw new VerdictError(code, `msg ${code}`, status);
      },
    });
    const res = await handleVerdictRequest(post(JSON.stringify(input)), d);
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: { code, message: `msg ${code}` } });
  });

  it("unknown error -> 500 upstream", async () => {
    const d = deps({
      getVerdict: async () => {
        throw new Error("kaboom");
      },
    });
    const res = await handleVerdictRequest(post(JSON.stringify(input)), d);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error.code).toBe("upstream");
    expect(body.error.message).not.toContain("kaboom");
  });

  it("success -> 200 { verdict } with no-store", async () => {
    const d = deps();
    const res = await handleVerdictRequest(post(JSON.stringify(input)), d);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ verdict });
    expect(d.getVerdict).toHaveBeenCalledWith(input);
  });

  it("passes the trimmed, parsed input to getVerdict", async () => {
    const d = deps();
    await handleVerdictRequest(post(JSON.stringify({ ...input, dispute: "  " + input.dispute + "  " })), d);
    expect(d.getVerdict).toHaveBeenCalledWith(input);
  });
});

describe("handleVerdictRequest: configuration is checked before the rate limit", () => {
  const misconfigured = (env: Env) => () => checkServerConfig(env);
  const prodNoUpstash: Env = { NODE_ENV: "production", ANTHROPIC_API_KEY: "sk-ant-api03-SECRET" };

  it.each([
    ["malformed JSON", "{not json"],
    ["an empty object", "{}"],
    ["a too-short dispute", JSON.stringify({ ...input, dispute: "abc" })],
  ])("%s -> 400, before the config check and without using a slot", async (_label, body) => {
    const limit = vi.fn(allow.limit);
    const checkConfig = vi.fn(misconfigured({ NODE_ENV: "production" }));
    const d = deps({ limiter: { limit }, checkConfig });
    const res = await handleVerdictRequest(post(body), d);
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_input");
    expect(checkConfig).not.toHaveBeenCalled();
    expect(limit).not.toHaveBeenCalled();
    expect(d.getVerdict).not.toHaveBeenCalled();
  });

  it.each([
    ["no API key", { NODE_ENV: "production", UPSTASH_REDIS_REST_URL: "u", UPSTASH_REDIS_REST_TOKEN: "t" }, 500],
    ["no Upstash in production", prodNoUpstash, 503],
    ["only the Upstash URL in production", { ...prodNoUpstash, UPSTASH_REDIS_REST_URL: "u" }, 503],
    ["only the Upstash token in production", { ...prodNoUpstash, UPSTASH_REDIS_REST_TOKEN: "t" }, 503],
  ] as const)("%s -> %i misconfigured, and no slot is used", async (_label, env, status) => {
    const limit = vi.fn(allow.limit);
    const d = deps({ limiter: { limit }, checkConfig: misconfigured(env) });
    const res = await handleVerdictRequest(post(JSON.stringify(input)), d);
    expect(res.status).toBe(status);
    const body = await res.json();
    expect(body.error.code).toBe("misconfigured");
    expect(JSON.stringify(body)).not.toContain("SECRET");
    expect(limit).not.toHaveBeenCalled();
    expect(d.getVerdict).not.toHaveBeenCalled();
  });

  it("a misconfigured server never uses up a visitor's slots", async () => {
    const limiter = createMemoryLimiter(2, 60_000);
    const limit = vi.fn(limiter.limit);
    let env: Env = prodNoUpstash;
    const d = deps({ limiter: { limit }, checkConfig: () => checkServerConfig(env) });
    for (let i = 0; i < 5; i++) expect((await handleVerdictRequest(post(JSON.stringify(input)), d)).status).toBe(503);
    expect(limit).not.toHaveBeenCalled();
    // Once fixed, the visitor still has their full allowance.
    env = { ...prodNoUpstash, UPSTASH_REDIS_REST_URL: "u", UPSTASH_REDIS_REST_TOKEN: "t", TINYCOURT_DAILY_CAP: "50" };
    expect((await handleVerdictRequest(post(JSON.stringify(input)), d)).status).toBe(200);
    expect((await handleVerdictRequest(post(JSON.stringify(input)), d)).status).toBe(200);
    expect((await handleVerdictRequest(post(JSON.stringify(input)), d)).status).toBe(429);
  });

  describe("Vercel Preview with no store connected, through the real limiter", () => {
    const preview: Env = { NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "preview" };
    const run = async (env: Env, cases: number) => {
      vi.resetModules();
      const { getRateLimiter: freshLimiter } = await import("@/lib/rateLimit");
      const limiter = { limit: (key: string) => freshLimiter(env).limit(key) };
      const d = deps({ limiter, checkConfig: () => checkServerConfig(env) });
      const statuses: number[] = [];
      for (let i = 0; i < cases; i++) statuses.push((await handleVerdictRequest(post(JSON.stringify(input)), d)).status);
      return { statuses, d };
    };

    it("practice mode is served, and the memory limit still caps it at 10 an hour", async () => {
      const { statuses } = await run({ ...preview, MOCK_VERDICT: "true" }, CASES_PER_HOUR + 1);
      expect(statuses).toEqual([...Array(CASES_PER_HOUR).fill(200), 429]);
    });

    it("live traffic fails closed even if NODE_ENV says development", async () => {
      const env = { ...preview, NODE_ENV: "development", ANTHROPIC_API_KEY: "sk-ant-api03-SECRET" };
      const { statuses, d } = await run(env, 3);
      expect(statuses).toEqual([503, 503, 503]);
      expect(d.getVerdict).not.toHaveBeenCalled();
    });

    it("practice still works if NODE_ENV says development", async () => {
      const { statuses } = await run({ ...preview, NODE_ENV: "development", MOCK_VERDICT: "true" }, 2);
      expect(statuses).toEqual([200, 200]);
    });

    it("live traffic fails closed with no verdict, even with the memory opt-in", async () => {
      const env = { ...preview, ANTHROPIC_API_KEY: "sk-ant-api03-SECRET", TINYCOURT_ALLOW_MEMORY_RATE_LIMIT: "true" };
      const { statuses, d } = await run(env, 3);
      expect(statuses).toEqual([503, 503, 503]);
      expect(d.getVerdict).not.toHaveBeenCalled();
    });
  });

  it("practice mode in production is served with no key and no Upstash", async () => {
    const limit = vi.fn(allow.limit);
    const d = deps({ limiter: { limit }, checkConfig: misconfigured({ NODE_ENV: "production", MOCK_VERDICT: "true" }) });
    expect((await handleVerdictRequest(post(JSON.stringify(input)), d)).status).toBe(200);
    expect(limit).toHaveBeenCalledTimes(1);
  });

  it("a failing rate limiter fails closed with a 503, no verdict, and nothing from the error in the body or log", async () => {
    const leak = "fetch failed: https://secret-host.upstash.io?token=SECRET";
    const d = deps({
      limiter: {
        limit: async () => {
          throw new TypeError(leak);
        },
      },
    });
    const res = await handleVerdictRequest(post(JSON.stringify(input)), d);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error.code).toBe("upstream");
    expect(JSON.stringify(body)).not.toMatch(/secret|upstash/i);
    expect(d.getVerdict).not.toHaveBeenCalled();
    const logged = vi.mocked(console.error).mock.calls.flat().map(String).join(" ");
    expect(logged).toContain("rate limiter failed (TypeError)");
    expect(logged).not.toMatch(/secret|upstash/i);
  });
});

describe("getRateLimiter", () => {
  it("refuses a memory limiter on Vercel for live traffic, whatever NODE_ENV says", async () => {
    vi.resetModules();
    const { getRateLimiter: fresh } = await import("@/lib/rateLimit");
    expect(() => fresh({ VERCEL: "1", NODE_ENV: "development", ANTHROPIC_API_KEY: "k" })).toThrow(
      /missing UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN/,
    );
  });

  it("refuses to build a limiter for live production traffic without Upstash, instead of quietly using memory", () => {
    expect(() => getRateLimiter({ NODE_ENV: "production", ANTHROPIC_API_KEY: "k" })).toThrow(
      /missing UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN/,
    );
    expect(() => getRateLimiter({ NODE_ENV: "production", UPSTASH_REDIS_REST_TOKEN: "t" })).toThrow(
      /missing UPSTASH_REDIS_REST_URL\)/,
    );
  });
});

function fakeClient(response: unknown) {
  const parse = vi.fn(async (_params: Record<string, unknown>) => response);
  return { client: { messages: { parse } } as unknown as VerdictClient, parse };
}

describe("requestVerdict", () => {
  const savedModel = process.env.ANTHROPIC_MODEL;
  afterEach(() => {
    if (savedModel === undefined) delete process.env.ANTHROPIC_MODEL;
    else process.env.ANTHROPIC_MODEL = savedModel;
  });

  const expectCode = async (p: Promise<unknown>, code: string) => {
    const err = await p.then(
      () => null,
      (e) => e,
    );
    expect(err).toBeInstanceOf(VerdictError);
    expect((err as VerdictError).code).toBe(code);
    return err as VerdictError;
  };

  it("stop_reason refusal -> refused", async () => {
    const { client } = fakeClient({ stop_reason: "refusal", parsed_output: null });
    await expectCode(requestVerdict(input, client), "refused");
  });

  it("stop_reason max_tokens -> truncated", async () => {
    const { client } = fakeClient({ stop_reason: "max_tokens", parsed_output: modelVerdict });
    await expectCode(requestVerdict(input, client), "truncated");
  });

  it("parsed_output null -> bad_output", async () => {
    const { client } = fakeClient({ stop_reason: "end_turn", parsed_output: null });
    await expectCode(requestVerdict(input, client), "bad_output");
  });

  it("only 2 findings -> bad_output", async () => {
    const { client } = fakeClient({
      stop_reason: "end_turn",
      parsed_output: { ...modelVerdict, findingsOfFact: ["One.", "Two."] },
    });
    const err = await expectCode(requestVerdict(input, client), "bad_output");
    expect(err.status).toBe(502);
  });

  it("valid output -> finalized verdict", async () => {
    const { client } = fakeClient({ stop_reason: "end_turn", parsed_output: modelVerdict });
    const v = await requestVerdict(input, client);
    expect(v).toEqual(verdict);
    expect(VerdictSchema.safeParse(v).success).toBe(true);
  });

  it("passes the filed names to the outcome check, so a name with a guilt word is read as a name", async () => {
    const named = { ...input, plaintiff: { ...input.plaintiff, name: "Innocent Smith" } };
    const parsed = { ...modelVerdict, winner: "plaintiff" as const, headline: "Innocent Smith Wins the Fridge War" };
    const { client } = fakeClient({ stop_reason: "end_turn", parsed_output: parsed });
    expect((await requestVerdict(named, client)).headline).toBe("Innocent Smith Wins the Fridge War");
    // The same headline without the names is read as a not-guilty finding and replaced.
    expect((await requestVerdict(input, client)).headline).not.toBe("Innocent Smith Wins the Fridge War");
  });

  it("SDK errors thrown by parse are classified", async () => {
    const client = {
      messages: {
        parse: async () => {
          throw new Anthropic.APIConnectionTimeoutError();
        },
      },
    } as unknown as VerdictClient;
    const err = await expectCode(requestVerdict(input, client), "timeout");
    expect(err.status).toBe(504);
  });

  it("uses the default model and a structured output format", async () => {
    delete process.env.ANTHROPIC_MODEL;
    const { client, parse } = fakeClient({ stop_reason: "end_turn", parsed_output: modelVerdict });
    await requestVerdict(input, client);
    expect(DEFAULT_MODEL).toBe("claude-sonnet-5-5");
    const params = parse.mock.calls[0][0] as {
      model: string;
      system: string;
      messages: { role: string; content: string }[];
      output_config: { format: unknown };
    };
    expect(params.model).toBe("claude-sonnet-5-5");
    expect(params.output_config.format).toBeDefined();
    expect(params.output_config.format).toMatchObject({ type: "json_schema" });
    expect(params.system).toContain("Hon. Ribbit");
    expect(params.messages[0].role).toBe("user");
    expect(params.messages[0].content).toContain("<evidence>");
    expect(params.messages[0].content).toContain(input.plaintiff.argument);
  });

  it("uses ANTHROPIC_MODEL when set", async () => {
    process.env.ANTHROPIC_MODEL = "claude-test-model";
    const { client, parse } = fakeClient({ stop_reason: "end_turn", parsed_output: modelVerdict });
    await requestVerdict(input, client);
    expect((parse.mock.calls[0][0] as { model: string }).model).toBe("claude-test-model");
  });
});

describe("classifyError", () => {
  it("VerdictError passes through unchanged", () => {
    const e = new VerdictError("refused", "x", 502);
    expect(classifyError(e)).toBe(e);
  });

  it("APIConnectionTimeoutError -> timeout 504", () => {
    const e = classifyError(new Anthropic.APIConnectionTimeoutError({ message: "timed out" }));
    expect(e.code).toBe("timeout");
    expect(e.status).toBe(504);
  });

  it("AuthenticationError and PermissionDeniedError -> misconfigured", () => {
    const auth = classifyError(new Anthropic.AuthenticationError(401, { type: "error" }, "bad key", new Headers()));
    expect(auth.code).toBe("misconfigured");
    expect(auth.status).toBe(500);
    const perm = classifyError(new Anthropic.PermissionDeniedError(403, { type: "error" }, "nope", new Headers()));
    expect(perm.code).toBe("misconfigured");
  });

  it("RateLimitError -> upstream 503", () => {
    const e = classifyError(new Anthropic.RateLimitError(429, { type: "error" }, "slow down", new Headers()));
    expect(e.code).toBe("upstream");
    expect(e.status).toBe(503);
  });

  it("other APIError -> upstream 502", () => {
    const e = classifyError(new Anthropic.InternalServerError(500, { type: "error" }, "oops", new Headers()));
    expect(e.code).toBe("upstream");
    expect(e.status).toBe(502);
    const conn = classifyError(new Anthropic.APIConnectionError({ message: "down" }));
    expect(conn.code).toBe("upstream");
  });

  it("generic AnthropicError -> bad_output", () => {
    const e = classifyError(new Anthropic.AnthropicError("could not parse"));
    expect(e.code).toBe("bad_output");
    expect(e.status).toBe(502);
  });

  it("anything else -> upstream 500", () => {
    for (const x of [new Error("x"), "string", null, undefined]) {
      const e = classifyError(x);
      expect(e.code).toBe("upstream");
      expect(e.status).toBe(500);
    }
  });
});

describe("rate limiting", () => {
  it("createMemoryLimiter allows 10 then blocks the 11th", async () => {
    expect(CASES_PER_HOUR).toBe(10);
    const l = createMemoryLimiter();
    for (let i = 0; i < 10; i++) expect((await l.limit("ip")).success).toBe(true);
    const blocked = await l.limit("ip");
    expect(blocked.success).toBe(false);
    expect(blocked.reset).toBeGreaterThan(Date.now());
    // Other keys are unaffected
    expect((await l.limit("other")).success).toBe(true);
  });

  it("the window slides", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 11, 16, 12));
      const l = createMemoryLimiter(2, 1000);
      expect((await l.limit("k")).success).toBe(true);
      expect((await l.limit("k")).success).toBe(true);
      expect((await l.limit("k")).success).toBe(false);
      vi.setSystemTime(new Date(2026, 11, 16, 12, 0, 1, 1));
      expect((await l.limit("k")).success).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("clientIp reads x-forwarded-for, then x-real-ip", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": " 9.9.9.9 , 1.1.1.1" }))).toBe("9.9.9.9");
    expect(clientIp(new Headers({ "x-real-ip": "8.8.8.8" }))).toBe("8.8.8.8");
    expect(clientIp(new Headers())).toBe("anonymous");
  });
});

describe("getClient", () => {
  it("throws misconfigured when ANTHROPIC_API_KEY is unset", () => {
    const saved = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      let err: unknown;
      try {
        getClient();
      } catch (e) {
        err = e;
      }
      expect(err).toBeInstanceOf(VerdictError);
      expect((err as VerdictError).code).toBe("misconfigured");
      expect((err as VerdictError).status).toBe(500);
    } finally {
      if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved;
    }
  });
});

describe("mockVerdict", () => {
  it('"[fail]" rejects with a VerdictError', async () => {
    await expect(mockVerdict({ ...input, dispute: "Socks [fail]" }, 0)).rejects.toBeInstanceOf(VerdictError);
  });

  it('"[ooj]" returns an out-of-jurisdiction verdict', async () => {
    const v = await mockVerdict({ ...input, dispute: "Something serious [ooj]" }, 0);
    expect(v.outOfJurisdiction).toBe(true);
    expect(v.jurisdictionNote.length).toBeGreaterThan(0);
    expect(VerdictSchema.safeParse(v).success).toBe(true);
  });

  it("returns a valid verdict for every judge, including [long]", async () => {
    for (const judge of ["biscuit", "mittens", "ribbit"] as const) {
      for (const dispute of [input.dispute, "A very long matter [long]"]) {
        const v = await mockVerdict({ ...input, judge, dispute }, 0);
        expect(v.outOfJurisdiction).toBe(false);
        expect(VerdictSchema.safeParse(v).success).toBe(true);
      }
    }
  });

  it("passes the filed names to the outcome check, as the live path does", async () => {
    // Find a filing the mock decides for the plaintiff, whose name holds a guilt word.
    const argumentsToTry = [
      input.plaintiff.argument,
      "We agreed on Monday at 9 that I would get the last dumpling, and I paid for them.",
      "On Tuesday at 7 we promised in writing that the fridge shelf was mine, and I bought the food.",
    ];
    const named = argumentsToTry
      .map((argument): CaseInput => ({ ...input, plaintiff: { name: "Innocent Smith", argument } }))
      .find((c) => mockModelVerdict(c).winner === "plaintiff");
    expect(named, "a plaintiff-win filing").toBeDefined();
    const raw = mockModelVerdict(named!);
    expect(raw.headline).toContain("Innocent Smith");
    // Without the names the headline reads as a not-guilty finding and would be replaced...
    expect(finalizeVerdict(raw).headline).not.toBe(raw.headline);
    // ...so keeping it proves mockVerdict handed the names over.
    expect((await mockVerdict(named!, 0)).headline).toBe(raw.headline);
  });

  describe("mockModelVerdict", () => {
    const disputes = [input.dispute, "A very long matter [long]"];
    const longNames: CaseInput = {
      ...input,
      plaintiff: { ...input.plaintiff, name: "P".repeat(24) },
      defendant: { ...input.defendant, name: "D".repeat(24) },
    };
    const cases = JUDGE_IDS.flatMap((judge) =>
      disputes.flatMap((dispute) => [
        [judge, dispute, { ...input, judge, dispute }] as const,
        [judge, dispute + " (long names)", { ...longNames, judge, dispute }] as const,
      ]),
    );

    it.each(cases)("%s / %s: deliberation fields pass finalizeVerdict within limits", (_j, _d, c) => {
      const raw = mockModelVerdict(c);
      expect(raw.considerations.length).toBeGreaterThanOrEqual(3);
      expect(raw.considerations.length).toBeLessThanOrEqual(4);
      expect(raw.monologue).toHaveLength(5);
      expect(raw.keyFacts.length).toBeGreaterThanOrEqual(2);
      expect(raw.biasDisclosure.length).toBeGreaterThan(0);

      // The raw mock already respects the app's limits, so finalize changes nothing for these fields.
      for (const k of raw.considerations) {
        expect(k.point.length).toBeLessThanOrEqual(VERDICT_LIMITS.point);
        expect(k.analysis.length).toBeLessThanOrEqual(VERDICT_LIMITS.analysis);
      }
      expect(raw.biasDisclosure.length).toBeLessThanOrEqual(VERDICT_LIMITS.biasDisclosure);
      for (const line of raw.monologue) expect(line.length).toBeLessThanOrEqual(VERDICT_LIMITS.monologueLine);

      const v = finalizeVerdict(raw);
      expect(VerdictSchema.safeParse(v).success).toBe(true);
      // [long] padding can end in a space, which finalize trims; otherwise nothing changes.
      const norm = (t: string) => t.replace(/\s+/g, " ").trim();
      expect(v.considerations).toEqual(
        raw.considerations.map((k) => ({ ...k, point: norm(k.point), analysis: norm(k.analysis) })),
      );
      expect(v.monologue).toEqual(raw.monologue.map(norm));
      expect(v.biasDisclosure).toBe(norm(raw.biasDisclosure));
    });

    it.each(cases)("%s / %s: the monologue argues from this case and keeps the outcome for the reveal", (_j, _d, c) => {
      const raw = mockModelVerdict(c);
      const said = raw.monologue.join(" ");
      expect(said).toContain(c.plaintiff.name);
      expect(said).toContain(c.defendant.name);
      expect(said).toContain(c.plaintiff.argument.split(/\s+/)[0]);
      expect(said).toContain(c.defendant.argument.split(/\s+/)[0]);
      const parties = { plaintiff: c.plaintiff.name, defendant: c.defendant.name };
      for (const line of raw.monologue) expect(revealsOutcome(line, parties), line).toBe(false);
      expect(said).not.toMatch(/guilty|side[s]? with/i);
    });

    const SHARED: CaseInput = {
      ...input,
      plaintiff: { ...input.plaintiff, argument: "Honestly it is rude and I am upset about it." },
      defendant: { ...input.defendant, argument: "Honestly it is rude and I am upset about it too." },
    };
    const groundingCases = [
      ...cases,
      ...JUDGE_IDS.flatMap((judge) =>
        [0, 1, 2, 3].map((i) => [judge, `shared fault ${i}`, { ...SHARED, judge, dispute: `Shared fault ${i}` }] as const),
      ),
    ];

    it("the shared-fault fixtures include a both_guilty ruling", () => {
      expect(groundingCases.some(([, , c]) => mockModelVerdict(c).winner === "both_guilty")).toBe(true);
    });

    it.each(groundingCases)("%s / %s: findings and key facts are attributed, and every quote comes from the filings", (_j, _d, c) => {
      const raw = mockModelVerdict(c);
      const p = c.plaintiff.name;
      const d = c.defendant.name;
      expect(raw.findingsOfFact).toHaveLength(3);
      expect(raw.findingsOfFact[0].startsWith(`The plaintiff, ${p}, testified that`)).toBe(true);
      expect(raw.findingsOfFact[1].startsWith(`The defendant, ${d}, testified that`)).toBe(true);
      expect(raw.findingsOfFact[2].startsWith("The dispute as filed concerns")).toBe(true);
      expect(raw.keyFacts.length).toBeGreaterThanOrEqual(2);
      for (const k of raw.keyFacts) expect(k.fact.startsWith(`${p}: `) || k.fact.startsWith(`${d}: `)).toBe(true);

      const filings = `${c.plaintiff.argument} ${c.defendant.argument}`;
      const quotes = [...raw.findingsOfFact, ...raw.keyFacts.map((k) => k.fact)].flatMap((t) =>
        [...t.matchAll(/"([^"]+)"/g)].map((m) => m[1].replace(/…$/, "")),
      );
      expect(quotes.length).toBeGreaterThanOrEqual(4);
      for (const q of quotes) expect(filings).toContain(q);
    });

    it.each(cases)("%s / %s: the last monologue line does not announce the outcome", (_j, _d, c) => {
      const last = mockModelVerdict(c).monologue.at(-1)!;
      expect(last).not.toMatch(/guilty/i);
      expect(last).not.toMatch(/judgment for/i);
    });

    it("considerations favor the winner when there is one", () => {
      for (const judge of JUDGE_IDS) {
        for (let i = 0; i < 12; i++) {
          const raw = mockModelVerdict({ ...input, judge, dispute: `Dispute number ${i}` });
          if (raw.winner === "both_guilty") continue;
          const tally = raw.considerations.filter((k) => k.favors === raw.winner).length;
          const other = raw.considerations.filter((k) => k.favors !== raw.winner && k.favors !== "neither").length;
          expect(tally).toBeGreaterThan(other);
        }
      }
    });

    it.each(cases)("%s / %s: reasoning fields are filled in and within limits", (_j, _d, c) => {
      const raw = mockModelVerdict(c);
      expect(raw.question.trim().length).toBeGreaterThan(0);
      expect(raw.steelman.plaintiff.trim().length).toBeGreaterThan(0);
      expect(raw.steelman.defendant.trim().length).toBeGreaterThan(0);
      expect(raw.decidingFactor.trim().length).toBeGreaterThan(0);
      expect(raw.holding.trim().length).toBeGreaterThan(0);
      expect(raw.goingForward.trim().length).toBeGreaterThan(0);
      expect(raw.question.length).toBeLessThanOrEqual(VERDICT_LIMITS.question);
      expect(raw.steelman.plaintiff.length).toBeLessThanOrEqual(VERDICT_LIMITS.steelman);
      expect(raw.steelman.defendant.length).toBeLessThanOrEqual(VERDICT_LIMITS.steelman);
      expect(raw.decidingFactor.length).toBeLessThanOrEqual(VERDICT_LIMITS.decidingFactor);
      expect(raw.holding.length).toBeLessThanOrEqual(VERDICT_LIMITS.holding);
      expect(raw.goingForward.length).toBeLessThanOrEqual(VERDICT_LIMITS.goingForward);
      for (const k of raw.considerations) expect(WEIGHTS).toContain(k.weight);

      const v = finalizeVerdict(raw);
      const norm = (t: string) => t.replace(/\s+/g, " ").trim();
      expect(v.holding).toBe(norm(raw.holding));
      expect(v.steelman).toEqual({ plaintiff: norm(raw.steelman.plaintiff), defendant: norm(raw.steelman.defendant) });
      expect(v.considerations.map((k) => k.weight)).toEqual(raw.considerations.map((k) => k.weight));
    });

    const VAGUE = "This is just so unfair and everyone knows it.";
    const CONCRETE = "We agreed on Monday that I get the last one, and I paid 12 dollars.";
    const pairs: [string, string][] = [
      [CONCRETE, VAGUE],
      [VAGUE, CONCRETE],
      ["Honestly it is rude and I am upset about it.", "Honestly it is rude and I am upset about it too."],
      ["I am upset, it is rude.", "You are wrong, it is mean."],
    ];

    it("holding names the winner and a decisive consideration favors the winner", () => {
      const winners = new Set<string>();
      for (const judge of JUDGE_IDS) {
        for (const [pa, da] of pairs) {
          for (let i = 0; i < 6; i++) {
            const c: CaseInput = {
              ...input,
              judge,
              dispute: `Dispute number ${i}`,
              plaintiff: { ...input.plaintiff, argument: pa },
              defendant: { ...input.defendant, argument: da },
            };
            const raw = mockModelVerdict(c);
            winners.add(raw.winner);
            expect(raw.considerations.some((k) => k.weight === "decisive")).toBe(true);
            if (raw.winner === "both_guilty") continue;
            const name = raw.winner === "plaintiff" ? c.plaintiff.name : c.defendant.name;
            const loser = raw.winner === "plaintiff" ? c.defendant.name : c.plaintiff.name;
            expect(raw.holding).toContain(name);
            expect(raw.holding).not.toContain(loser);
            expect(raw.considerations.some((k) => k.weight === "decisive" && k.favors === raw.winner)).toBe(true);
            expect(raw.considerations.some((k) => k.weight === "decisive" && k.favors !== raw.winner && k.favors !== "neither")).toBe(false);
          }
        }
      }
      // The sample is large enough to exercise every outcome.
      expect([...winners].sort()).toEqual(["both_guilty", "defendant", "plaintiff"]);
    });

    it("the more concrete account wins, and its words are quoted as the deciding fact", () => {
      for (const [pa, da, expected] of [
        [CONCRETE, VAGUE, "plaintiff"],
        [VAGUE, CONCRETE, "defendant"],
      ] as const) {
        const raw = mockModelVerdict({ ...input, plaintiff: { ...input.plaintiff, argument: pa }, defendant: { ...input.defendant, argument: da } });
        expect(raw.winner).toBe(expected);
        expect(raw.keyFacts[0].favors).toBe(expected);
        expect(raw.keyFacts[0].fact).toContain("We agreed on Monday");
        expect(raw.decidingFactor).toContain("We agreed on Monday");
      }
    });

    it("[ooj] has empty deliberation fields", () => {
      const raw = mockModelVerdict({ ...input, dispute: "Something serious [ooj]" });
      expect(raw.considerations).toEqual([]);
      expect(raw.monologue).toEqual([]);
      expect(raw.biasDisclosure).toBe("");
      expect(raw.question).toBe("");
      expect(raw.holding).toBe("");
      expect(raw.steelman).toEqual({ plaintiff: "", defendant: "" });
    });
  });
});
