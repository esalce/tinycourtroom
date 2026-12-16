import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { buildSystemPrompt, buildUserMessage } from "./prompt";
import {
  ModelVerdictSchema,
  VerdictFormatError,
  finalizeVerdict,
  type ApiErrorCode,
  type CaseInput,
  type ModelVerdict,
  type Verdict,
} from "./schema";
import { mockModelVerdict } from "./mockVerdict";

export const DEFAULT_MODEL = "claude-sonnet-5-5";
export const REQUEST_TIMEOUT_MS = 50_000;

export class VerdictError extends Error {
  constructor(
    public code: ApiErrorCode,
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "VerdictError";
  }
}

/** The slice of the SDK client we use, so tests can pass a fake. */
export interface VerdictClient {
  messages: Pick<Anthropic["messages"], "parse">;
}

let cachedClient: Anthropic | null = null;

export function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new VerdictError("misconfigured", "The court has no clerk on duty (API key missing).", 500);
  }
  // One 50 second attempt: a full written opinion takes time to write, and a
  // retry would not fit inside the 55 s client limit. The player can file again.
  cachedClient ??= new Anthropic({ timeout: REQUEST_TIMEOUT_MS, maxRetries: 0 });
  return cachedClient;
}

type Effort = "low" | "medium" | "high";

function readEffort(): Effort {
  const e = process.env.ANTHROPIC_EFFORT;
  // Medium by default: real reasoning needs some thought. "low" is faster.
  return e === "low" || e === "high" ? e : "medium";
}

export async function requestVerdict(input: CaseInput, client: VerdictClient): Promise<Verdict> {
  let response;
  try {
    response = await client.messages.parse({
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      max_tokens: 8000,
      system: buildSystemPrompt(input),
      messages: [{ role: "user", content: buildUserMessage(input) }],
      output_config: {
        effort: readEffort(),
        format: zodOutputFormat(ModelVerdictSchema),
      },
    });
  } catch (err) {
    throw classifyError(err);
  }

  if (response.stop_reason === "refusal") {
    throw new VerdictError("refused", "The judge declined to rule on this case.", 502);
  }
  if (response.stop_reason === "max_tokens") {
    throw new VerdictError("truncated", "The judge's ruling was cut off mid-sentence.", 502);
  }
  const parsed = response.parsed_output as ModelVerdict | null;
  if (!parsed) {
    throw new VerdictError("bad_output", "The judge's ruling was illegible.", 502);
  }
  return finalizeOrThrow(parsed);
}

export function finalizeOrThrow(parsed: ModelVerdict): Verdict {
  try {
    return finalizeVerdict(parsed);
  } catch (err) {
    if (err instanceof VerdictFormatError) {
      throw new VerdictError("bad_output", "The judge's ruling was missing pages.", 502);
    }
    throw err;
  }
}

export function classifyError(err: unknown): VerdictError {
  if (err instanceof VerdictError) return err;
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return new VerdictError("timeout", "The judge took too long to decide.", 504);
  }
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return new VerdictError("misconfigured", "The court's credentials were rejected.", 500);
  }
  if (err instanceof Anthropic.RateLimitError) {
    return new VerdictError("upstream", "The court is very busy right now.", 503);
  }
  if (err instanceof Anthropic.APIError) {
    return new VerdictError("upstream", "The court's clerk could not be reached.", 502);
  }
  if (err instanceof Anthropic.AnthropicError) {
    // Thrown by messages.parse when the structured output does not parse (often truncation).
    return new VerdictError("bad_output", "The judge's ruling was illegible.", 502);
  }
  return new VerdictError("upstream", "Something went wrong in chambers.", 500);
}

export function isMockMode(): boolean {
  return process.env.MOCK_VERDICT === "true";
}

export async function mockVerdict(input: CaseInput, delayMs = 1800): Promise<Verdict> {
  await new Promise((r) => setTimeout(r, delayMs));
  if (input.dispute.includes("[fail]")) {
    throw new VerdictError("upstream", "The judge fell asleep (mock failure).", 502);
  }
  return finalizeOrThrow(mockModelVerdict(input));
}
