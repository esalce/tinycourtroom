import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLOSED_MESSAGE, classifyError, requestVerdict, spendLimitKind, type VerdictClient } from "@/lib/verdictService";
import { handleVerdictRequest } from "@/lib/verdictHandler";
import { createMemoryLimiter, type RateLimiter } from "@/lib/rateLimit";
import type { CaseInput } from "@/lib/schema";

/** An error exactly as the SDK builds it from an HTTP response. */
const apiError = (status: number, type: string, message: string, extra: Record<string, unknown> = {}) =>
  Anthropic.APIError.generate(
    status,
    { type: "error", error: { type, message, ...extra }, request_id: "req_011Spend" },
    undefined,
    new Headers({ "request-id": "req_011Spend" }),
  );

// The documented messages (Claude API docs, Rate limits > Setting your own spend limit).
const WORKSPACE_LIMIT = "You have reached your specified workspace API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.";
const ORG_LIMIT = "You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.";

const input: CaseInput = {
  dispute: "Which movie to watch on Friday",
  plaintiff: { name: "Maya", argument: "We agreed to alternate picks and I picked last week, so it is my turn now." },
  defendant: { name: "Jules", argument: "It is my birthday this week, so I should choose the movie for once." },
  judge: "biscuit",
};
const post = () =>
  new Request("http://localhost/api/verdict", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.5" },
    body: JSON.stringify(input),
  });
const failingClient = (err: unknown): VerdictClient => ({
  messages: {
    parse: vi.fn(async () => {
      throw err;
    }),
  },
}) as unknown as VerdictClient;
const allow: RateLimiter = { limit: async () => ({ success: true, reset: 0 }) };
const logged = () => vi.mocked(console.error).mock.calls.flat().map(String).join("\n");

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("recognizing the spend limit", () => {
  it.each([
    ["the workspace limit", WORKSPACE_LIMIT],
    ["the organization limit", ORG_LIMIT],
  ])("%s 400 is a spend limit", (_label, message) => {
    const err = apiError(400, "invalid_request_error", message);
    expect(err).toBeInstanceOf(Anthropic.BadRequestError);
    expect(spendLimitKind(err)).toBe("spend_limit");
  });

  it("the usage tier's monthly cap (429 enforced_spend_limit_reached) is a spend cap", () => {
    const err = apiError(429, "rate_limit_error", "Monthly spend cap reached.", { details: { error_code: "enforced_spend_limit_reached" } });
    expect(err).toBeInstanceOf(Anthropic.RateLimitError);
    expect(spendLimitKind(err)).toBe("spend_cap");
  });

  it.each([
    ["an ordinary validation 400", apiError(400, "invalid_request_error", "messages: at least one message is required")],
    ["a 400 that only mentions the phrase later", apiError(400, "invalid_request_error", `Bad field. ${WORKSPACE_LIMIT}`)],
    ["a different error type with the same text", apiError(400, "api_error", WORKSPACE_LIMIT)],
    ["the same text on a 403", apiError(403, "permission_error", WORKSPACE_LIMIT)],
    ["an ordinary 429", apiError(429, "rate_limit_error", "Number of requests has exceeded your rate limit.")],
    ["a plain Error with the text", new Error(WORKSPACE_LIMIT)],
  ])("%s is not", (_label, err) => {
    expect(spendLimitKind(err)).toBeNull();
  });
});

describe("classifying it", () => {
  it.each([
    ["workspace limit 400", apiError(400, "invalid_request_error", WORKSPACE_LIMIT), "anthropic_spend_limit_400"],
    ["organization limit 400", apiError(400, "invalid_request_error", ORG_LIMIT), "anthropic_spend_limit_400"],
    [
      "tier cap 429",
      apiError(429, "rate_limit_error", "Monthly spend cap reached.", { details: { error_code: "enforced_spend_limit_reached" } }),
      "anthropic_spend_cap_429",
    ],
  ])("%s -> 503 unavailable, a closed message, and a fixed diagnostic", (_label, err, diagnostic) => {
    const e = classifyError(err);
    expect(e).toMatchObject({ code: "unavailable", status: 503, message: CLOSED_MESSAGE, diagnostic, requestId: "req_011Spend" });
  });

  it("the visitor's message says nothing about money, limits or the API", () => {
    expect(CLOSED_MESSAGE).toBe("The court has adjourned for now. Please come back later.");
    expect(CLOSED_MESSAGE).not.toMatch(/spend|limit|budget|usage|credit|\$|api|anthropic|claude/i);
  });

  it("an unrelated 400 keeps the old behavior: 502 upstream, not 'adjourned'", () => {
    const e = classifyError(apiError(400, "invalid_request_error", "messages: at least one message is required"));
    expect(e).toMatchObject({ code: "upstream", status: 502, diagnostic: "anthropic_400" });
    expect(e.message).not.toBe(CLOSED_MESSAGE);
  });

  it("an ordinary 429 is still 'very busy', not 'adjourned'", () => {
    const e = classifyError(apiError(429, "rate_limit_error", "Number of requests has exceeded your rate limit."));
    expect(e).toMatchObject({ code: "upstream", status: 503, diagnostic: "anthropic_429" });
  });

  it("a request id that is not a plain id is dropped", () => {
    const err = Anthropic.APIError.generate(
      400,
      { type: "error", error: { type: "invalid_request_error", message: WORKSPACE_LIMIT } },
      undefined,
      new Headers({ "request-id": "req bad id; drop" }),
    );
    expect(classifyError(err).requestId).toBeNull();
  });
});

describe("through the verdict handler", () => {
  it("the cap -> 503 with the closed message, and a log of fixed codes only", async () => {
    const err = apiError(400, "invalid_request_error", WORKSPACE_LIMIT);
    const res = await handleVerdictRequest(post(), { limiter: allow, getVerdict: (i) => requestVerdict(i, failingClient(err)) });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: { code: "unavailable", message: CLOSED_MESSAGE } });

    const log = logged();
    expect(log).toBe("[tinycourt] verdict failed: code=unavailable status=503 diag=anthropic_spend_limit_400 request_id=req_011Spend");
    // No raw API text, filings or secrets.
    expect(log).not.toMatch(/usage limits|regain|2027|Maya|Jules|movie|birthday|sk-ant|stack|at /);
  });

  it("an unrelated 400 -> 502, logged as anthropic_400 without its message", async () => {
    const err = apiError(400, "invalid_request_error", "messages.0.content: Input should be a valid list (Maya's filing)");
    const res = await handleVerdictRequest(post(), { limiter: allow, getVerdict: (i) => requestVerdict(i, failingClient(err)) });
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe("upstream");
    const log = logged();
    expect(log).toBe("[tinycourt] verdict failed: code=upstream status=502 diag=anthropic_400 request_id=req_011Spend");
    expect(log).not.toMatch(/Input should|Maya/);
  });

  it("an unexpected error is logged as 'unexpected', without its message", async () => {
    const res = await handleVerdictRequest(post(), {
      limiter: allow,
      getVerdict: async () => {
        throw new Error("secret sk-ant-api03-XYZ and Maya's text");
      },
    });
    expect(res.status).toBe(500);
    expect(logged()).toBe("[tinycourt] verdict failed: code=upstream status=500 diag=unexpected");
  });

  it("stays fail-closed: no verdict is returned while capped", async () => {
    const err = apiError(400, "invalid_request_error", ORG_LIMIT);
    const res = await handleVerdictRequest(post(), { limiter: allow, getVerdict: (i) => requestVerdict(i, failingClient(err)) });
    expect(res.ok).toBe(false);
    expect(await res.json()).not.toHaveProperty("verdict");
  });

  it("today, each failed attempt still uses one of the visitor's cases", async () => {
    // Documents current behavior: the limit is taken before the judge is called.
    const err = apiError(400, "invalid_request_error", WORKSPACE_LIMIT);
    const limiter = createMemoryLimiter(2, 60_000);
    const d = { limiter, getVerdict: (i: CaseInput) => requestVerdict(i, failingClient(err)) };
    expect((await handleVerdictRequest(post(), d)).status).toBe(503);
    expect((await handleVerdictRequest(post(), d)).status).toBe(503);
    expect((await handleVerdictRequest(post(), d)).status).toBe(429);
  });
});
