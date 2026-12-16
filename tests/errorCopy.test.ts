import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ErrorDialog, errorAnnouncement, type ErrorDialogProps } from "@/components/Courtroom";
import { DAILY_CAP_MESSAGE, HOURLY_LIMIT_MESSAGE } from "@/lib/verdictHandler";
import { CLOSED_MESSAGE } from "@/lib/verdictService";
import { CLOSED_RECOVERY, MISCONFIGURED_RECOVERY, STILL_HERE, canRetryNow, leadLine, parseRetryAfter, phraseCoversSeconds, recoveryLine, waitPhrase } from "@/lib/recovery";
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

  it("limits with a known reset say the case is kept, editing works now, and when filing again can work", () => {
    expect(recoveryLine("rate_limited", 1500)).toBe("Your case is still here. You can edit it now, and file it again in 25 minutes.");
    expect(recoveryLine("daily_cap", 7 * 3600)).toBe("Your case is still here. You can edit it now, and file it again in 7 hours.");
    expect(recoveryLine("daily_cap", null)).toBe("Your case is still here. You can edit it now, and file it again later.");
  });

  it("limits with a known reset never invite an immediate retry", () => {
    for (const code of ["rate_limited", "daily_cap"] as const) {
      expect(recoveryLine(code, 600)).not.toMatch(/try again/i);
      expect(canRetryNow(code)).toBe(false);
    }
  });

  it("a spend limit or closure names no reset time, whatever Retry-After says", () => {
    for (const sec of [null, 60, 900, 7 * 3600]) {
      const line = recoveryLine("unavailable", sec);
      expect(line).toBe(CLOSED_RECOVERY);
      expect(line).not.toMatch(/\bin \d|minute|hour|tomorrow|today|midnight/i);
    }
    expect(CLOSED_RECOVERY).toMatch(/edit it/);
    expect(CLOSED_RECOVERY).toMatch(/can't say when/);
    expect(canRetryNow("unavailable")).toBe(false);
  });

  it("a configuration fault says filing again won't work, and offers no retry", () => {
    for (const sec of [null, 120]) expect(recoveryLine("misconfigured", sec)).toBe(MISCONFIGURED_RECOVERY);
    expect(MISCONFIGURED_RECOVERY).not.toMatch(/try again|later|\bin \d/i);
    expect(MISCONFIGURED_RECOVERY).toMatch(/won't work until the court is set up/);
    expect(canRetryNow("misconfigured")).toBe(false);
  });

  it("invalid input asks for an edit, not a retry", () => {
    expect(recoveryLine("invalid_input", null)).toBe("Your case is still here. Edit it, then file it again.");
    expect(canRetryNow("invalid_input")).toBe(false);
  });

  it("errors that may pass on a retry keep the try-again line and the retry button", () => {
    for (const code of [null, "upstream", "timeout", "bad_output", "truncated", "refused"] as const) {
      expect(recoveryLine(code, 120)).toBe(STILL_HERE);
      expect(canRetryNow(code)).toBe(true);
    }
  });

  it("the lead line is a recess for limits and closures, and a sleeping judge only for faults in chambers", () => {
    for (const code of ["rate_limited", "daily_cap", "unavailable"] as const) expect(leadLine("Hon. Biscuit", code)).toBe("Hon. Biscuit has called a recess.");
    expect(leadLine("Hon. Biscuit", "misconfigured")).toBe("Hon. Biscuit can't take the bench right now.");
    for (const code of [null, "upstream", "timeout"] as const) expect(leadLine("Hon. Biscuit", code)).toBe("Hon. Biscuit has fallen asleep on the bench.");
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
    for (const line of [STILL_HERE, recoveryLine("daily_cap", 60), CLOSED_RECOVERY, MISCONFIGURED_RECOVERY]) {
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
  });

  it("announces reason then recovery", () => {
    expect(errorAnnouncement(DAILY_CAP_MESSAGE, "daily_cap", 3 * 3600)).toBe(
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
    const css = readFileSync("components/Courtroom.module.css", "utf8");
    expect(css).toMatch(/\.errorDialog\[data-compact\] \.dialogActions\s*\{[^}]*flex-wrap:\s*nowrap/);
  });

  it("the ERROR phase renders the dialog with that style and the compact/pinned flags", () => {
    // Wiring only: what the dialog does with these props is checked on rendered markup below,
    // and the whole transition in a real browser.
    const src = readFileSync("components/Courtroom.tsx", "utf8");
    const block = /\{state\.phase === "ERROR" && \(\s*<ErrorDialog\b([\s\S]*?)\/>\s*\)\}/.exec(src)?.[1] ?? "";
    expect(block).toContain("style={errorDialogStyle}");
    expect(block).toMatch(/compact=\{(compactError \|\| fit\.cramped|fit\.cramped \|\| compactError)\}/);
    expect(block).toContain("pinned={fit.cramped}");
    expect(block).toContain("headingRef={errorHeadingRef}");
    expect(block).toContain("error={state.error}");
    expect(block).toContain("errorCode={state.errorCode}");
    expect(block).toContain("retryAfterSec={state.retryAfterSec}");
    expect(block).toMatch(/onRetry=\{\(\) => dispatch\(\{ type: "RETRY" \}\)\}/);
    expect(block).toMatch(/onEdit=\{\(\) => \{\s*setEditedFromError\(true\);\s*dispatch\(\{ type: "EDIT_CASE" \}\);\s*\}\}/);
    expect(src.match(/<ErrorDialog\b/g)).toHaveLength(1);
  });
});

describe("the rendered error dialog", () => {
  const base: ErrorDialogProps = {
    judgeName: "Judge Biscuit",
    error: "The judge fell asleep (mock failure).",
    errorCode: "upstream",
    retryAfterSec: null,
    style: { position: "absolute" },
    onRetry: () => {},
    onEdit: () => {},
  };
  const render = (p: Partial<ErrorDialogProps> = {}) => renderToStaticMarkup(createElement(ErrorDialog, { ...base, ...p }));
  const openTag = (html: string) => /^<section\b[^>]*>/.exec(html)?.[0] ?? "";
  const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

  it("is a single section whose own tag carries the label, style and flags", () => {
    const html = render({ compact: true, pinned: true });
    expect(html.startsWith("<section")).toBe(true);
    expect(html.endsWith("</section>")).toBe(true);
    expect(html.match(/<section\b/g)).toHaveLength(1);
    const tag = openTag(html);
    expect(tag).toContain('aria-labelledby="error-heading"');
    expect(tag).toContain('style="position:absolute"');
    expect(tag).toContain('data-compact="true"');
    expect(tag).toContain('data-pinned="true"');
  });

  it.each([
    [true, false],
    [false, true],
  ])("sets each flag from its own prop (compact %s, pinned %s)", (compact, pinned) => {
    const tag = openTag(render({ compact, pinned }));
    expect(tag.includes('data-compact="true"')).toBe(compact);
    expect(tag.includes('data-pinned="true"')).toBe(pinned);
  });

  it("leaves the flags off when not compact or pinned", () => {
    const tag = openTag(render({ compact: false, pinned: undefined }));
    expect(tag).toContain('aria-labelledby="error-heading"');
    expect(tag).not.toContain("data-compact");
    expect(tag).not.toContain("data-pinned");
  });

  it("is labelled by its own focusable heading", () => {
    const html = render();
    expect(html.match(/id="error-heading"/g)).toHaveLength(1);
    const h2 = /<h2\b([^>]*)>([^<]*)<\/h2>/.exec(html);
    expect(h2?.[1]).toContain('id="error-heading"');
    expect(h2?.[1]).toContain('tabindex="-1"');
    expect(h2?.[2]).toBe("Court is in recess");
  });

  const buttonsOf = (html: string) => [...html.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)].map((b) => ({ attrs: b[1], label: b[2] }));

  it.each([
    ["daily cap", DAILY_CAP_MESSAGE, "daily_cap", 3 * 3600, "has called a recess.", "Your case is still here. You can edit it now, and file it again in 3 hours."],
    ["hourly limit", HOURLY_LIMIT_MESSAGE, "rate_limited", 61, "has called a recess.", "Your case is still here. You can edit it now, and file it again in 2 minutes."],
    ["first spend-limit error", CLOSED_MESSAGE, "unavailable", null, "has called a recess.", CLOSED_RECOVERY],
    ["spend-limit closure", CLOSED_MESSAGE, "unavailable", 900, "has called a recess.", CLOSED_RECOVERY],
    ["missing key", "The court has no clerk on duty (API key missing).", "misconfigured", null, "can't take the bench right now.", MISCONFIGURED_RECOVERY],
    ["unset daily cap", "The court is closed until its daily limit is set up.", "misconfigured", null, "can't take the bench right now.", MISCONFIGURED_RECOVERY],
  ] as const)("%s: shows the reason and recovery, offers only Edit, and the live region says the same", (_, error, code, sec, lead, recovery) => {
    const html = render({ error, errorCode: code, retryAfterSec: sec });
    const para = text(/<p\b[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "");
    expect(para).toBe(`Judge Biscuit ${lead} ${error} ${recovery}`);
    expect(errorAnnouncement(error, code, sec)).toBe(`Court is in recess. ${error} ${recovery}`);
    const buttons = buttonsOf(html);
    expect(buttons.map((b) => b.label)).toEqual(["Edit the case"]);
    expect(buttons[0].attrs).toContain('data-variant="primary"');
  });

  it("falls back to a generic reason and the plain recovery line", () => {
    const para = text(/<p\b[^>]*>([\s\S]*?)<\/p>/.exec(render({ error: null, errorCode: null, retryAfterSec: null }))?.[1] ?? "");
    expect(para).toBe(`Judge Biscuit has fallen asleep on the bench. Something went wrong in chambers. ${STILL_HERE}`);
  });

  it("a fault that may pass on a retry puts retry (primary) then edit in the actions row after the copy", () => {
    const html = render();
    expect(buttonsOf(html).map((b) => b.attrs.includes('data-variant="primary"'))).toEqual([true, false]);
    const actions = /<div class="([^"]*)">([\s\S]*)<\/div><\/section>$/.exec(html);
    expect(actions?.[1]).toContain("dialogActions");
    const buttons = [...(actions?.[2] ?? "").matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)];
    expect(buttons.map((b) => b[2])).toEqual(["Wake the judge", "Edit the case"]);
    for (const b of buttons) expect(b[1]).toContain('type="button"');
    expect(html.indexOf("<p")).toBeLessThan(html.indexOf("<button"));
  });

  it("wires retry and edit to their own handlers", () => {
    const onRetry = vi.fn();
    const onEdit = vi.fn();
    const buttons: { label: string; onClick: () => void }[] = [];
    const walk = (n: ReactNode) => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (!isValidElement(n)) return;
      const props = n.props as { children?: ReactNode; onClick?: () => void };
      if (n.type === "button") buttons.push({ label: String(props.children).trim(), onClick: props.onClick! });
      walk(props.children);
    };
    walk(ErrorDialog({ ...base, onRetry, onEdit }));
    expect(buttons.map((b) => b.label)).toEqual(["Wake the judge", "Edit the case"]);
    buttons[0].onClick();
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
    buttons[1].onClick();
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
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
