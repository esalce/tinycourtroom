import type { ApiErrorCode } from "./schema";

/**
 * What the error dialog says after the reason: what happens to the case, and
 * when filing it again can work. The case lives only in the open page, so this
 * promises nothing about storage.
 *
 * Refusals that will not lift on an immediate retry (the visitor's hourly
 * limit, the site's daily cap, a closed court) say when to file again, using
 * the server's Retry-After when it sent one. Everything else may well work on
 * a retry now.
 */
export const STILL_HERE = "Your case is still here, so you can try again or edit it.";

/** Codes whose refusal lasts for a while, so an immediate retry would only fail again. */
export const TIMED_CODES: readonly ApiErrorCode[] = ["rate_limited", "unavailable"];

/**
 * When filing again can work, never sooner than the server said: every phrase
 * rounds Retry-After *up* to a whole minute or hour, so following it cannot
 * lead to a retry before the limit lifts. "later" when no time was sent.
 *   1–60 s       → "in 1 minute"
 *   61 s–120 min → "in N minutes"   (N = whole minutes, rounded up)
 *   over 120 min → "in N hours"     (N = whole hours, rounded up)
 */
export function waitPhrase(retryAfterSec: number | null | undefined): string {
  if (!retryAfterSec || !Number.isFinite(retryAfterSec) || retryAfterSec <= 0) return "later";
  const minutes = Math.ceil(retryAfterSec / 60);
  if (minutes <= 1) return "in 1 minute";
  if (minutes <= 120) return `in ${minutes} minutes`;
  return `in ${Math.ceil(retryAfterSec / 3600)} hours`;
}

/** The longest delay, in seconds, that `waitPhrase` can describe with this phrase (for tests and reviews). */
export function phraseCoversSeconds(phrase: string): number | null {
  const m = /^in (\d+) (minute|minutes|hours)$/.exec(phrase);
  if (!m) return null;
  return Number(m[1]) * (m[2] === "hours" ? 3600 : 60);
}

export function recoveryLine(code: ApiErrorCode | null | undefined, retryAfterSec: number | null | undefined): string {
  if (code && TIMED_CODES.includes(code)) {
    return `Your case is still here. You can edit it now, and file it again ${waitPhrase(retryAfterSec)}.`;
  }
  return STILL_HERE;
}

/** Retry-After as whole seconds; only the delay-seconds form is sent by this app's server. */
export function parseRetryAfter(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value.trim())) return null;
  return Number(value.trim());
}
