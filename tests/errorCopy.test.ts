import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { errorAnnouncement } from "@/components/Courtroom";
import { DAILY_CAP_MESSAGE, HOURLY_LIMIT_MESSAGE } from "@/lib/verdictHandler";
import { CLOSED_MESSAGE } from "@/lib/verdictService";
import { STILL_HERE, parseRetryAfter, phraseCoversSeconds, recoveryLine, waitPhrase } from "@/lib/recovery";
import { caseReducer, createCaseMeta, initialCaseState } from "@/lib/caseMachine";

vi.mock("next/font/google", () => ({}));

describe("recovery copy", () => {
  it.each([
    [null, "later"],
    [undefined, "later"],
    [0, "later"],
    [-5, "later"],
    [Number.NaN, "later"],
    [1, "in 1 minute"],
    [60, "in 1 minute"],
    [61, "in 2 minutes"],
    [90, "in 2 minutes"],
    [119, "in 2 minutes"],
    [120, "in 2 minutes"],
    [121, "in 3 minutes"],
    [25 * 60, "in 25 minutes"],
    [59 * 60 + 1, "in 60 minutes"],
    [60 * 60, "in 60 minutes"],
    [61 * 60, "in 61 minutes"],
    [89 * 60, "in 89 minutes"],
    [120 * 60, "in 120 minutes"],
    [120 * 60 + 1, "in 3 hours"],
    [3 * 3600, "in 3 hours"],
    [7 * 3600, "in 7 hours"],
    [7 * 3600 + 1, "in 8 hours"],
    [24 * 3600, "in 24 hours"],
  ])("waits %j seconds as %j", (sec, phrase) => {
    expect(waitPhrase(sec as number)).toBe(phrase);
  });

  it("never understates the server's delay, from 1 second to 2 days", () => {
    for (let sec = 1; sec <= 2 * 86400; sec += sec < 7300 ? 1 : 37) {
      const covers = phraseCoversSeconds(waitPhrase(sec));
      expect(covers, `${sec}s -> ${waitPhrase(sec)}`).not.toBeNull();
      expect(covers!).toBeGreaterThanOrEqual(sec);
    }
  });

  it("says no 'about', which would suggest it could be sooner", () => {
    for (const sec of [30, 90, 3700, 25200]) expect(waitPhrase(sec)).not.toMatch(/about|soon|around/);
  });

  it("timed refusals say the case is kept, editing works now, and when filing again can work", () => {
    expect(recoveryLine("rate_limited", 1500)).toBe("Your case is still here. You can edit it now, and file it again in 25 minutes.");
    expect(recoveryLine("unavailable", 7 * 3600)).toBe("Your case is still here. You can edit it now, and file it again in 7 hours.");
    expect(recoveryLine("unavailable", null)).toBe("Your case is still here. You can edit it now, and file it again later.");
  });

  it("timed refusals never invite an immediate retry", () => {
    for (const code of ["rate_limited", "unavailable"] as const) {
      expect(recoveryLine(code, 600)).not.toMatch(/try again/i);
    }
  });

  it("other errors keep the try-again line", () => {
    for (const code of [null, "upstream", "timeout", "bad_output", "truncated", "refused", "misconfigured", "invalid_input"] as const) {
      expect(recoveryLine(code, 120)).toBe(STILL_HERE);
    }
  });

  it("server messages state the reason only, so the timing is said once", () => {
    for (const m of [DAILY_CAP_MESSAGE, HOURLY_LIMIT_MESSAGE, CLOSED_MESSAGE]) {
      expect(m).not.toMatch(/come back|later|tomorrow|try again/i);
    }
  });

  it("parses only whole-second Retry-After values", () => {
    expect(parseRetryAfter("120")).toBe(120);
    expect(parseRetryAfter(" 7 ")).toBe(7);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("Wed, 21 Oct 2026 07:28:00 GMT")).toBeNull();
    expect(parseRetryAfter("-3")).toBeNull();
  });

  it("promises nothing about storage", () => {
    for (const line of [STILL_HERE, recoveryLine("unavailable", 60)]) {
      expect(line).not.toMatch(/on file|saved|stored|kept|server|record/i);
    }
    expect(readFileSync("components/Courtroom.tsx", "utf8")).not.toMatch(/kept on file|Your case is saved/);
  });
});

describe("the announcement and state carry the same recovery line as the dialog", () => {
  it("the live region's ERROR case uses the full announcement with code and wait", () => {
    const src = readFileSync("components/Courtroom.tsx", "utf8");
    const errorCase = /case "ERROR":\s*return ([^;]+);/.exec(src)?.[1];
    expect(errorCase).toBe("errorAnnouncement(state.error, state.errorCode, state.retryAfterSec)");
    expect(src).toContain("{recoveryLine(state.errorCode, state.retryAfterSec)}");
  });

  it("announces reason then recovery", () => {
    expect(errorAnnouncement(DAILY_CAP_MESSAGE, "unavailable", 3 * 3600)).toBe(
      `Court is in recess. ${DAILY_CAP_MESSAGE} Your case is still here. You can edit it now, and file it again in 3 hours.`,
    );
    expect(errorAnnouncement(null)).toBe(`Court is in recess. Something went wrong in chambers. ${STILL_HERE}`);
  });

  it("the case machine keeps the code and wait with the error, and clears them on retry, edit and success", () => {
    const input = {
      dispute: "Who left the oven on",
      plaintiff: { name: "Ana", argument: "I came home to a hot kitchen." },
      defendant: { name: "Ben", argument: "It was already on when I arrived." },
      judge: "biscuit" as const,
    };
    const draft = { ...initialCaseState.draft, dispute: input.dispute, plaintiffName: "Ana", defendantName: "Ben" };
    let s = caseReducer(initialCaseState, { type: "FILL", draft });
    s = caseReducer(s, { type: "SUBMIT", input, meta: createCaseMeta() });
    s = caseReducer(s, { type: "REQUEST_FAILED", requestId: s.requestId, message: HOURLY_LIMIT_MESSAGE, code: "rate_limited", retryAfterSec: 600 });
    s = caseReducer(s, { type: "TRIAL_DONE" });
    expect(s).toMatchObject({ phase: "ERROR", errorCode: "rate_limited", retryAfterSec: 600, filed: input });
    const edited = caseReducer(s, { type: "EDIT_CASE" });
    expect(edited).toMatchObject({ phase: "FILING", error: null, errorCode: null, retryAfterSec: null });
    expect(edited.draft).toEqual(draft);
    const retried = caseReducer(s, { type: "RETRY" });
    expect(retried).toMatchObject({ error: null, errorCode: null, retryAfterSec: null });
  });
});

describe("the error dialog grows to fit its text", () => {
  it("keeps its bottom edge and layout height, and may grow up to the stage top margin", async () => {
    const { growUp } = await import("@/components/Courtroom");
    const { LAYOUTS } = await import("@/components/layout");
    for (const layout of Object.values(LAYOUTS)) {
      const r = layout.errorDialog;
      for (const scale of [1, 1.6, 3]) {
        const st = growUp(r, layout.H, scale);
        expect(st.bottom).toBeCloseTo((layout.H - r.y - r.h) * scale);
        expect(st.minHeight).toBeCloseTo(r.h * scale);
        expect(st.maxHeight).toBeCloseTo((r.y + r.h - 4) * scale);
        expect(st).not.toHaveProperty("top");
        expect(st).not.toHaveProperty("height");
      }
    }
  });

  it("is what the error dialog uses", () => {
    const src = readFileSync("components/Courtroom.tsx", "utf8");
    expect(src).toContain("const errorDialogStyle: CSSProperties = fit.cramped ? PINNED_DIALOG : growUp(errorRect, layout.H, s);");
    expect(src).toMatch(/cramped: W \* f\.scale > w \+ 0\.5 \|\| H \* f\.scale > h \+ 0\.5/);
    expect(src).toContain("data-compact={compactError || fit.cramped || undefined} data-pinned={fit.cramped || undefined}");
    const css = readFileSync("components/Courtroom.module.css", "utf8");
    expect(css).toMatch(/\.errorDialog\[data-compact\] \.dialogActions\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(src).toMatch(/<section className=\{`\$\{styles\.errorDialog\} pixel-box`\} style=\{errorDialogStyle\}[^>]*aria-labelledby="error-heading">/);
  });
});

describe("over a clipped stage (zoomed-in or tiny viewports)", () => {
  it("the error dialog is pinned inside the viewport and scrolls within itself if it must", async () => {
    const { PINNED_DIALOG } = await import("@/components/Courtroom");
    expect(PINNED_DIALOG).toEqual({ position: "fixed", left: 8, right: 8, top: 8, maxHeight: "calc(100dvh - 16px)" });
  });
});

describe("the actions stay visible when the dialog must scroll", () => {
  it("pins them in a sticky footer that covers the dialog's bottom padding", () => {
    const css = readFileSync("components/Courtroom.module.css", "utf8");
    expect(css).toMatch(/\.errorDialog \.dialogActions\s*\{[^}]*position:\s*sticky;[^}]*bottom:\s*-16px;[^}]*background:\s*var\(--cream\)/);
    expect(css).toMatch(/\.errorDialog\[data-compact\] \.dialogActions\s*\{[^}]*bottom:\s*-10px/);
  });
});
