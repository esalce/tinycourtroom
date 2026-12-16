import { describe, expect, it, vi } from "vitest";
import {
  MEMORY_OPT_IN,
  checkServerConfig,
  createConfigCheck,
  hostedPlatform,
  memoryOptInAccepted,
  planRateLimit,
  type Env,
} from "@/lib/serverConfig";

// Values that must never appear in a response or a log line.
const KEY = "sk-ant-api03-SECRET-KEY-VALUE";
const URL = "https://secret-host.upstash.io";
const TOKEN = "SECRET-UPSTASH-TOKEN";

const prodLive = (over: Env = {}): Env => ({ NODE_ENV: "production", ANTHROPIC_API_KEY: KEY, ...over });
const full = { UPSTASH_REDIS_REST_URL: URL, UPSTASH_REDIS_REST_TOKEN: TOKEN };
const noSecrets = (text: string) => {
  for (const secret of [KEY, URL, TOKEN]) expect(text).not.toContain(secret);
};

describe("planRateLimit", () => {
  it("uses Upstash when both variables are set (trimmed)", () => {
    expect(planRateLimit(prodLive({ UPSTASH_REDIS_REST_URL: ` ${URL} `, UPSTASH_REDIS_REST_TOKEN: TOKEN }))).toEqual({
      kind: "upstash",
      url: URL,
      token: TOKEN,
    });
  });

  it("production live traffic with neither variable is unavailable, naming both", () => {
    expect(planRateLimit(prodLive())).toEqual({
      kind: "unavailable",
      missing: ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
      optInIgnored: null,
    });
  });

  it.each([
    ["only the URL", { UPSTASH_REDIS_REST_URL: URL }, "UPSTASH_REDIS_REST_TOKEN"],
    ["only the token", { UPSTASH_REDIS_REST_TOKEN: TOKEN }, "UPSTASH_REDIS_REST_URL"],
    ["a blank token", { UPSTASH_REDIS_REST_URL: URL, UPSTASH_REDIS_REST_TOKEN: "   " }, "UPSTASH_REDIS_REST_TOKEN"],
  ])("production live traffic with %s is unavailable, naming the missing one", (_label, vars, missing) => {
    expect(planRateLimit(prodLive(vars))).toEqual({ kind: "unavailable", missing: [missing], optInIgnored: null });
  });

  it("development falls back to memory silently when nothing is set", () => {
    expect(planRateLimit({ NODE_ENV: "development", ANTHROPIC_API_KEY: KEY })).toEqual({ kind: "memory", warning: null });
    expect(planRateLimit({ NODE_ENV: "test" })).toEqual({ kind: "memory", warning: null });
  });

  it("development with partial settings falls back to memory, warning which one is missing", () => {
    const plan = planRateLimit({ NODE_ENV: "development", UPSTASH_REDIS_REST_URL: URL });
    expect(plan.kind).toBe("memory");
    const warning = plan.kind === "memory" ? plan.warning! : "";
    expect(warning).toContain("UPSTASH_REDIS_REST_TOKEN is not set");
    expect(warning).toContain("UPSTASH_REDIS_REST_URL is ignored");
    noSecrets(warning);
  });

  it("production practice mode keeps the memory limit, with a warning", () => {
    const plan = planRateLimit({ NODE_ENV: "production", MOCK_VERDICT: "true" });
    expect(plan).toEqual({
      kind: "memory",
      warning: "UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are not set: using a per-instance in-memory rate limit.",
    });
  });

  it(`production live traffic may opt in to memory only with ${MEMORY_OPT_IN}=true`, () => {
    expect(planRateLimit(prodLive({ [MEMORY_OPT_IN]: "true" })).kind).toBe("memory");
    expect(planRateLimit(prodLive({ [MEMORY_OPT_IN]: "1" })).kind).toBe("unavailable");
    expect(planRateLimit(prodLive({ [MEMORY_OPT_IN]: "TRUE" })).kind).toBe("unavailable");
  });

  it('MOCK_VERDICT must be exactly "true" to count as practice mode', () => {
    expect(planRateLimit(prodLive({ MOCK_VERDICT: "1" })).kind).toBe("unavailable");
    expect(planRateLimit(prodLive({ MOCK_VERDICT: "false" })).kind).toBe("unavailable");
  });
});

describe("checkServerConfig", () => {
  it("passes a fully configured production server", () => {
    expect(checkServerConfig(prodLive(full))).toBeNull();
  });

  it("practice mode needs neither the key nor Upstash, in any environment", () => {
    expect(checkServerConfig({ NODE_ENV: "production", MOCK_VERDICT: "true" })).toBeNull();
    expect(checkServerConfig({ NODE_ENV: "development", MOCK_VERDICT: "true" })).toBeNull();
  });

  it("development needs the key but not Upstash", () => {
    expect(checkServerConfig({ NODE_ENV: "development", ANTHROPIC_API_KEY: KEY })).toBeNull();
  });

  it.each([
    ["unset", {}],
    ["blank", { ANTHROPIC_API_KEY: "  " }],
  ])("a %s API key is a 500 misconfigured, checked before the rate limit", (_label, keyVars) => {
    const problem = checkServerConfig({ NODE_ENV: "production", ...full, ...keyVars });
    expect(problem).toMatchObject({ code: "misconfigured", status: 500 });
    expect(problem!.message).toBe("The court has no clerk on duty (API key missing).");
    expect(problem!.log).toContain("ANTHROPIC_API_KEY is not set");
    // Also reported in development, where Upstash is optional.
    expect(checkServerConfig({ NODE_ENV: "development", ...keyVars })).toMatchObject({ status: 500 });
  });

  it.each([
    ["no Upstash variables", {}, "UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN"],
    ["only the URL", { UPSTASH_REDIS_REST_URL: URL }, "UPSTASH_REDIS_REST_TOKEN)"],
    ["only the token", { UPSTASH_REDIS_REST_TOKEN: TOKEN }, "UPSTASH_REDIS_REST_URL)"],
  ])("production live traffic with %s is a 503, with a secret-free message and log", (_label, vars, named) => {
    const problem = checkServerConfig(prodLive(vars));
    expect(problem).toMatchObject({ code: "misconfigured", status: 503 });
    expect(problem!.log).toContain(`missing ${named}`);
    expect(problem!.log).toContain(MEMORY_OPT_IN);
    expect(problem!.message).not.toMatch(/UPSTASH|ANTHROPIC/);
    noSecrets(problem!.message);
    noSecrets(problem!.log);
  });

  it("the opt-in lets a private production run use the memory limit", () => {
    expect(checkServerConfig(prodLive({ [MEMORY_OPT_IN]: "true" }))).toBeNull();
  });
});

describe("the memory opt-in on a hosted platform", () => {
  const onVercel = (vercelEnv: string, over: Env = {}) => prodLive({ VERCEL: "1", VERCEL_ENV: vercelEnv, ...over });

  it("is honoured off-platform, for a private `next start` on your own machine", () => {
    expect(memoryOptInAccepted(prodLive({ [MEMORY_OPT_IN]: "true" }))).toBe(true);
    expect(hostedPlatform(prodLive())).toBeNull();
    expect(checkServerConfig(prodLive({ [MEMORY_OPT_IN]: "true" }))).toBeNull();
  });

  it.each(["production", "preview"])("is ignored on Vercel %s, which then fails closed without Upstash", (vercelEnv) => {
    const env = onVercel(vercelEnv, { [MEMORY_OPT_IN]: "true" });
    expect(hostedPlatform(env)).toBe("Vercel");
    expect(memoryOptInAccepted(env)).toBe(false);
    expect(planRateLimit(env)).toEqual({
      kind: "unavailable",
      missing: ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
      optInIgnored: "Vercel",
    });
    const problem = checkServerConfig(env);
    expect(problem).toMatchObject({ code: "misconfigured", status: 503 });
    expect(problem!.log).toContain(`${MEMORY_OPT_IN} is ignored on Vercel`);
    expect(problem!.log).toContain("MOCK_VERDICT=true");
    noSecrets(problem!.log);
    noSecrets(problem!.message);
  });

  it("is ignored even with a partial Upstash configuration on Vercel", () => {
    const plan = planRateLimit(onVercel("production", { [MEMORY_OPT_IN]: "true", UPSTASH_REDIS_REST_URL: URL }));
    expect(plan).toEqual({ kind: "unavailable", missing: ["UPSTASH_REDIS_REST_TOKEN"], optInIgnored: "Vercel" });
  });

  it("does not change a fully configured Vercel deployment: Upstash is used", () => {
    expect(planRateLimit(onVercel("production", { [MEMORY_OPT_IN]: "true", ...full })).kind).toBe("upstash");
    expect(checkServerConfig(onVercel("production", full))).toBeNull();
  });

  it("leaves the practice site working on Vercel without a key or Upstash", () => {
    const env: Env = { NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production", MOCK_VERDICT: "true" };
    expect(checkServerConfig(env)).toBeNull();
    expect(planRateLimit(env).kind).toBe("memory");
  });

  it("logs nothing about the opt-in when it was not set", () => {
    expect(checkServerConfig(onVercel("preview"))!.log).not.toContain(MEMORY_OPT_IN + " is ignored");
  });
});

describe("createConfigCheck", () => {
  it("logs each distinct problem once per instance, with no secret values", () => {
    let env: Env = prodLive({ UPSTASH_REDIS_REST_URL: URL });
    const log = vi.fn();
    const check = createConfigCheck(() => env, log);
    for (let i = 0; i < 3; i++) expect(check()?.status).toBe(503);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toMatch(/^\[tinycourt\] Refusing live verdicts in production/);

    env = { NODE_ENV: "production", ...full };
    expect(check()?.status).toBe(500);
    expect(check()?.status).toBe(500);
    expect(log).toHaveBeenCalledTimes(2);

    env = prodLive(full);
    expect(check()).toBeNull();
    expect(log).toHaveBeenCalledTimes(2);
    for (const [line] of log.mock.calls) noSecrets(line);
  });

  it("reads the environment on every call, so a fixed config takes effect without a restart", () => {
    let env: Env = prodLive();
    const check = createConfigCheck(() => env, () => {});
    expect(check()).not.toBeNull();
    env = prodLive(full);
    expect(check()).toBeNull();
  });
});
