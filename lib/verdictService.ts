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
import type { Parties } from "./outcome";

export const DEFAULT_MODEL = "claude-sonnet-5-5";
export const REQUEST_TIMEOUT_MS = 50_000;

export class VerdictError extends Error {
  constructor(
    public code: ApiErrorCode,
    message: string,
    public status: number,
    /** A short, fixed code for the server log. Never the raw API error. */
    public diagnostic: string = code,
    /** Anthropic's request id, when there is one, for support. */
    public requestId: string | null = null,
  ) {
    super(message);
    this.name = "VerdictError";
  }
}

/**
 * The documented spend-limit errors: a 400 invalid_request_error whose message
 * starts with one of these when a limit you set is reached, and a 429 with the
 * enforced_spend_limit_reached code when the usage tier's monthly cap is.
 */
const SPEND_LIMIT_PREFIXES = [
  "You have reached your specified API usage limits",
  "You have reached your specified workspace API usage limits",
];
export const SPEND_CAP_CODE = "enforced_spend_limit_reached";

export function spendLimitKind(err: unknown): "spend_limit" | "spend_cap" | null {
  if (!(err instanceof Anthropic.APIError)) return null;
  const message = typeof err.apiMessage === "string" ? err.apiMessage : "";
  if (err.status === 400 && err.type === "invalid_request_error" && SPEND_LIMIT_PREFIXES.some((p) => message.startsWith(p))) {
    return "spend_limit";
  }
  if (err.status === 429 && (err.errorCode === SPEND_CAP_CODE || (err.type as string | null) === SPEND_CAP_CODE)) return "spend_cap";
  return null;
}

/** Shown to visitors while the API budget is used up. Says nothing about the budget itself. */
export const CLOSED_MESSAGE = "The court has adjourned for now.";

const safeRequestId = (id: unknown) => (typeof id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : null);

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
  return finalizeOrThrow(parsed, partiesOf(input));
}

const partiesOf = (input: CaseInput): Parties => ({ plaintiff: input.plaintiff.name, defendant: input.defendant.name });

export function finalizeOrThrow(parsed: ModelVerdict, parties?: Parties): Verdict {
  try {
    return finalizeVerdict(parsed, parties);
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
    return new VerdictError("timeout", "The judge took too long to decide.", 504, "anthropic_timeout");
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new VerdictError("upstream", "The court's clerk could not be reached.", 502, "anthropic_connection");
  }
  if (err instanceof Anthropic.APIError) {
    const requestId = safeRequestId(err.requestID);
    const status = typeof err.status === "number" ? err.status : "unknown";
    const spend = spendLimitKind(err);
    if (spend) {
      return new VerdictError("unavailable", CLOSED_MESSAGE, 503, `anthropic_${spend}_${status}`, requestId);
    }
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      return new VerdictError("misconfigured", "The court's credentials were rejected.", 500, `anthropic_${status}`, requestId);
    }
    if (err instanceof Anthropic.RateLimitError) {
      return new VerdictError("upstream", "The court is very busy right now.", 503, "anthropic_429", requestId);
    }
    return new VerdictError("upstream", "The court's clerk could not be reached.", 502, `anthropic_${status}`, requestId);
  }
  if (err instanceof Anthropic.AnthropicError) {
    // Thrown by messages.parse when the structured output does not parse (often truncation).
    return new VerdictError("bad_output", "The judge's ruling was illegible.", 502, "anthropic_unparsed");
  }
  return new VerdictError("upstream", "Something went wrong in chambers.", 500, "unexpected");
}

export async function mockVerdict(input: CaseInput, delayMs = 1800): Promise<Verdict> {
  await new Promise((r) => setTimeout(r, delayMs));
  if (input.dispute.includes("[fail]")) {
    throw new VerdictError("upstream", "The judge fell asleep (mock failure).", 502);
  }
  return finalizeOrThrow(mockModelVerdict(input), partiesOf(input));
}
