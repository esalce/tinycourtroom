import type { ApiErrorCode } from "./schema";

/**
 * What the error dialog says around the reason: a lead line, what happens to
 * the case, and when filing it again can work. The case lives only in the open
 * page, so this promises nothing about storage.
 *
 * Only the visitor's hourly limit and the site's daily cap have a reset time
 * the server knows; they quote it from Retry-After. A spend limit (or the
 * court closing after one) lifts whenever the owner's budget allows, which the
 * app cannot know, so that copy names no time. A configuration fault will not
 * clear on a retry at all. Everything else may well work on a retry now.
 */
export const STILL_HERE = "Your case is still here, so you can try again or edit it.";
export const CLOSED_RECOVERY = "Your case is still here, and you can edit it. The court can't say when it will reopen, so please try again later.";
export const MISCONFIGURED_RECOVERY = "Your case is still here, and you can edit it, but filing again won't work until the court is set up.";

/** Codes with a known reset, quoted from Retry-After. */
export const TIMED_CODES: readonly ApiErrorCode[] = ["rate_limited", "daily_cap"];

/** Codes where pressing retry straight away cannot succeed, so the dialog offers only "Edit the case". */
export const NO_IMMEDIATE_RETRY: readonly ApiErrorCode[] = ["rate_limited", "daily_cap", "unavailable", "misconfigured", "invalid_input"];

export function canRetryNow(code: ApiErrorCode | null | undefined): boolean {
  return !code || !NO_IMMEDIATE_RETRY.includes(code);
}

/** The dialog's first sentence: a recess for limits and closures, not a sleeping judge. */
export function leadLine(judgeName: string, code: ApiErrorCode | null | undefined): string {
  if (code === "rate_limited" || code === "daily_cap" || code === "unavailable") return `${judgeName} has called a recess.`;
  if (code === "misconfigured") return `${judgeName} can't take the bench right now.`;
  return `${judgeName} has fallen asleep on the bench.`;
}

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
  if (code === "unavailable") return CLOSED_RECOVERY;
  if (code === "misconfigured") return MISCONFIGURED_RECOVERY;
  if (code === "invalid_input") return "Your case is still here. Edit it, then file it again.";
  return STILL_HERE;
}

/** Retry-After as whole seconds; only the delay-seconds form is sent by this app's server. */
export function parseRetryAfter(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value.trim())) return null;
  return Number(value.trim());
}
