"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type Ref } from "react";
import { Scene, SceneFx } from "./Scene";
import { CaseForm } from "./CaseForm";
import { SceneControls } from "./SceneControls";
import { TitleScreen, type Screen } from "./TitleScreen";
import { VerdictLayer } from "./VerdictLayer";
import { fitStage, LAYOUTS, shouldRefit, type Orientation, type Rect } from "./layout";
import { useCourtDirector } from "@/animations/useCourtDirector";
import { caseReducer, createCaseMeta, initialCaseState } from "@/lib/caseMachine";
import { pickSample } from "@/lib/sampleCases";
import { VerdictSchema, type ApiErrorBody, type CaseInput } from "@/lib/schema";
import { getJudge } from "@/lib/judges";
import { ThemeProvider } from "./ThemeContext";
import { getTheme, loadTheme, saveTheme, type ThemeId } from "@/lib/themes";
import { play, setSoundTheme } from "@/lib/sound";
import styles from "./Courtroom.module.css";
import { outcomeSentence } from "@/lib/outcome";
import { canRetryNow, leadLine, parseRetryAfter, recoveryLine } from "@/lib/recovery";
import type { ApiErrorCode } from "@/lib/schema";

const CLIENT_TIMEOUT_MS = 55_000;

const THEMES_STATUS: Record<ThemeId, string> = {
  winter: "Happy holidays from the bench.",
  spring: "The court is in bloom.",
  summer: "Court is in session. Sunscreen is mandatory.",
  autumn: "Court of the harvest moon.",
  disco: "Order in the groove!",
};

/** The error dialog over a clipped stage: inside the viewport, scrolling within itself if it must. */
export const PINNED_DIALOG: CSSProperties = {
  position: "fixed",
  left: 8,
  right: 8,
  top: 8,
  maxHeight: "calc(100dvh - 16px)",
};

/** A stage rect as a box anchored at its bottom edge that grows upward to fit, from its own height to the stage's top margin. */
export function growUp(r: Rect, stageH: number, scale: number, margin = 4): CSSProperties {
  const bottom = r.y + r.h;
  return {
    left: r.x * scale,
    width: r.w * scale,
    bottom: (stageH - bottom) * scale,
    minHeight: r.h * scale,
    maxHeight: (bottom - margin) * scale,
  };
}

/** An error response from the verdict API, with what the dialog needs to say when to file again. */
class ApiFailure extends Error {
  constructor(
    message: string,
    public code: ApiErrorCode | null,
    public retryAfterSec: number | null,
  ) {
    super(message);
  }
}

/** The live-region text for an error: the specific reason, then the same recovery line the dialog shows. */
export function errorAnnouncement(
  error: string | null | undefined,
  code: ApiErrorCode | null = null,
  retryAfterSec: number | null = null,
): string {
  return `Court is in recess. ${error ?? "Something went wrong in chambers."} ${recoveryLine(code, retryAfterSec)}`;
}

export type ErrorDialogProps = {
  judgeName: string;
  error: string | null;
  errorCode: ApiErrorCode | null;
  retryAfterSec: number | null;
  style: CSSProperties;
  compact?: boolean;
  pinned?: boolean;
  headingRef?: Ref<HTMLHeadingElement>;
  onRetry: () => void;
  onEdit: () => void;
};

/** The "court is in recess" dialog: lead line, specific reason, recovery line, then retry (when it can work) and edit. */
export function ErrorDialog({ judgeName, error, errorCode, retryAfterSec, style, compact, pinned, headingRef, onRetry, onEdit }: ErrorDialogProps) {
  // Retrying a limit, closure or configuration fault straight away can only fail
  // again (and a retry under the daily cap would spend an hourly slot), so those
  // offer editing alone; the copy says when filing again can work.
  const retry = canRetryNow(errorCode);
  return (
    <section className={`${styles.errorDialog} pixel-box`} style={style} data-compact={compact || undefined} data-pinned={pinned || undefined} aria-labelledby="error-heading">
      <h2 id="error-heading" ref={headingRef} tabIndex={-1} className={styles.dialogTitle}>
        Court is in recess
      </h2>
      <p>
        {leadLine(judgeName, errorCode)}{" "}
        <span className={styles.errorDetail}>{error ?? "Something went wrong in chambers."}</span>{" "}
        {recoveryLine(errorCode, retryAfterSec)}
      </p>
      <div className={styles.dialogActions}>
        {retry && (
          <button type="button" className="pixel-btn" data-variant="primary" onClick={onRetry}>
            Wake the judge
          </button>
        )}
        <button type="button" className="pixel-btn" data-variant={retry ? undefined : "primary"} onClick={onEdit}>
          Edit the case
        </button>
      </div>
    </section>
  );
}

/** A text field has focus on a touch screen, so an on-screen keyboard is likely open. */
function typingOnTouch(): boolean {
  const el = document.activeElement;
  const text =
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement && !["radio", "checkbox", "button", "submit", "reset", "range", "color", "file"].includes(el.type));
  return text && window.matchMedia("(pointer: coarse)").matches;
}

export function Courtroom() {
  const [state, dispatch] = useReducer(caseReducer, initialCaseState);
  // `cramped`: even at its smallest scale the stage is larger than the space for it (zoomed-in
  // or tiny viewports), so it is clipped and dialogs must not rely on its coordinates.
  const [fit, setFit] = useState<{ orientation: Orientation; scale: number; cramped?: boolean }>({ orientation: "landscape", scale: 0 });
  const [focusSide, setFocusSide] = useState<"plaintiff" | "defendant" | null>(null);
  // Set by "Edit the case": the form that mounts next focuses its title once.
  // Cleared as soon as that form is on screen, so no later mount refocuses.
  const [editedFromError, setEditedFromError] = useState(false);
  const [themeId, setThemeId] = useState<ThemeId>("winter");
  const [screen, setScreen] = useState<Screen | null>("title");
  const theme = getTheme(themeId);
  const rootRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorHeadingRef = useRef<HTMLHeadingElement>(null);

  const layout = LAYOUTS[fit.orientation];
  const s = fit.scale || 2;

  /* ---------- seasonal theme ---------- */
  useEffect(() => {
    setThemeId(loadTheme());
  }, []);
  useEffect(() => {
    setSoundTheme(themeId);
    const root = document.documentElement;
    root.style.setProperty("--page", theme.room.page);
    root.style.setProperty("--page-dark", theme.room.pageDark);
    root.dataset.theme = themeId;
  }, [themeId, theme]);
  const chooseTheme = useCallback((id: ThemeId) => {
    setThemeId(id);
    saveTheme(id);
    setSoundTheme(id);
    play("theme");
  }, []);

  /* ---------- fit the stage to the viewport ---------- */
  const fittedWidth = useRef<number | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const vw = document.documentElement.clientWidth;
      if (!shouldRefit(typingOnTouch(), fittedWidth.current, vw)) return;
      fittedWidth.current = vw;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const header = rootRef.current?.querySelector("header")?.offsetHeight ?? 52;
      const w = vw - 16;
      const h = vh - header - 16;
      const f = fitStage(Math.max(w, 160), Math.max(h, 160));
      const { W, H } = LAYOUTS[f.orientation];
      setFit({ ...f, cramped: W * f.scale > w + 0.5 || H * f.scale > h + 0.5 });
    };
    measure();
    const header = rootRef.current?.querySelector("header");
    const ro = header ? new ResizeObserver(measure) : null;
    if (header) ro?.observe(header);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    // Leaving a field (keyboard closed, or focus moved on): re-fit to whatever
    // space there is now. Moving to the next field keeps the keyboard and the fit.
    let refit: ReturnType<typeof setTimeout> | undefined;
    const afterTyping = () => {
      clearTimeout(refit);
      refit = setTimeout(measure, 80);
    };
    document.addEventListener("focusout", afterTyping);
    return () => {
      ro?.disconnect();
      clearTimeout(refit);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      document.removeEventListener("focusout", afterTyping);
    };
  }, []);

  /* ---------- ask the court ---------- */
  useEffect(() => {
    if (!state.requestId || !state.filed || state.replay) return;
    if (state.phase !== "IN_SESSION" && state.phase !== "DELIBERATING") return;
    const requestId = state.requestId;
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, CLIENT_TIMEOUT_MS);

    fetch("/api/verdict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state.filed),
      signal: ctrl.signal,
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as { verdict?: unknown } & Partial<ApiErrorBody> | null;
        if (!res.ok) {
          throw new ApiFailure(
            body?.error?.message ?? "The court could not be reached.",
            body?.error?.code ?? null,
            parseRetryAfter(res.headers.get("Retry-After")),
          );
        }
        const parsed = VerdictSchema.safeParse(body?.verdict);
        if (!parsed.success) throw new Error("The ruling arrived in an unreadable state.");
        dispatch({ type: "VERDICT_RECEIVED", requestId, verdict: parsed.data });
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted && !timedOut) return; // superseded or unmounted
        const message = timedOut
          ? "The judge took too long to decide."
          : err instanceof Error && err.message !== "Failed to fetch"
            ? err.message
            : "The court could not be reached. Check your connection.";
        const failure = err instanceof ApiFailure && !timedOut ? err : null;
        dispatch({ type: "REQUEST_FAILED", requestId, message, code: failure?.code ?? null, retryAfterSec: failure?.retryAfterSec ?? null });
      })
      .finally(() => clearTimeout(timer));

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // Only a new request id starts a request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.requestId]);

  const judgeId = state.filed?.judge ?? state.draft.judge;
  const pName = state.filed?.plaintiff.name ?? state.draft.plaintiffName;
  const dName = state.filed?.defendant.name ?? state.draft.defendantName;

  /* ---------- animation director ---------- */
  const focusHeading = useCallback(() => headingRef.current?.focus({ preventScroll: true }), []);
  const director = useCourtDirector({
    rootRef,
    phase: state.phase,
    runId: state.runId,
    sceneKey: `${fit.orientation}-${judgeId}-${themeId}`,
    layout,
    theme,
    focusSide: state.phase === "FILING" ? focusSide : null,
    verdict: state.verdict,
    hasError: !!state.error,
    plaintiffName: state.filed?.plaintiff.name ?? state.draft.plaintiffName,
    defendantName: state.filed?.defendant.name ?? state.draft.defendantName,
    onTrialDone: () => dispatch({ type: "TRIAL_DONE" }),
    onDeliberationDone: () => dispatch({ type: "DELIBERATION_DONE" }),
    focusHeading,
  });

  useEffect(() => {
    if (state.phase === "ERROR") errorHeadingRef.current?.focus();
  }, [state.phase]);

  useEffect(() => {
    if (editedFromError && state.phase === "FILING") setEditedFromError(false);
  }, [editedFromError, state.phase]);

  /* ---------- derived view data ---------- */
  const announcement = useMemo(() => {
    switch (state.phase) {
      case "IN_SESSION":
        return state.filed ? `Court is in session. ${state.filed.plaintiff.name} versus ${state.filed.defendant.name}. All rise.` : "";
      case "DELIBERATING":
        return `${getJudge(judgeId).name} is deliberating.`;
      case "VERDICT": {
        const v = state.verdict;
        if (!v || !state.filed) return "";
        if (v.outOfJurisdiction) return "The court cannot rule on this matter. A note from the judge is shown.";
        const f = state.filed;
        const who = outcomeSentence(v.winner, f.plaintiff.name, f.defendant.name);
        return `${getJudge(judgeId).name} addresses the court: ${v.monologue.join(" ")} ${who} ${v.headline}`;
      }
      case "ERROR":
        return errorAnnouncement(state.error, state.errorCode, state.retryAfterSec);
      default:
        return "";
    }
  }, [state.phase, state.verdict, state.filed, judgeId]);

  const px = (r: Rect): CSSProperties => ({ left: r.x * s, top: r.y * s, width: r.w * s, height: r.h * s });
  // The error dialog keeps its bottom edge and grows upward to fit its text, up to the
  // top of the stage, so the reason, recovery line and both buttons stay on screen.
  // On a small stage the text is compacted, and in landscape the dialog may use the whole stage.
  const compactError = layout.H * s < 560;
  const errorRect: Rect =
    compactError && layout.orientation === "landscape" ? { x: 4, y: 4, w: layout.W - 8, h: layout.H - 8 } : layout.errorDialog;
  // A clipped stage could hide part of the dialog, so pin it to the viewport instead.
  const errorDialogStyle: CSSProperties = fit.cramped ? PINNED_DIALOG : growUp(errorRect, layout.H, s);
  // Give the form more room when the stage is small.
  const dialogRect: Rect =
    layout.dialog.w * s < 380 && fit.orientation === "landscape"
      ? { x: 6, y: 4, w: layout.W - 12, h: layout.H - 8 }
      : layout.dialog;

  const canSkip = state.phase === "IN_SESSION" || state.phase === "DELIBERATING" || state.phase === "VERDICT";

  return (
    <ThemeProvider value={theme}>
    <div className={styles.app} ref={rootRef}>
      <SceneControls
        canSkip={canSkip}
        onSkip={director.skip}
        themeId={themeId}
        onTheme={chooseTheme}
        onHome={state.phase === "FILING" && !screen ? () => setScreen("title") : undefined}
        status={
          <>
          {state.phase === "DELIBERATING" ? (
            <span key="deliberating" data-a="status" />
          ) : (
            <span key={state.phase}>
              {state.phase === "FILING" && (screen ? THEMES_STATUS[themeId] : "The court is accepting filings.")}
              {state.phase === "IN_SESSION" && (state.replay ? "Replaying the trial…" : "Court is in session.")}
              {state.phase === "VERDICT" &&
                (state.verdict?.outOfJurisdiction ? "The court has adjourned." : "The ruling has been entered.")}
              {state.phase === "ERROR" && "Court is in recess."}
            </span>
          )}
          </>
        }
      />

      <main className={styles.main}>
        <div
          className={styles.stageWrap}
          data-phase={state.phase}
          style={
            {
              width: fit.scale ? layout.W * s : 0,
              height: fit.scale ? layout.H * s : 0,
              "--s": s,
              visibility: fit.scale ? "visible" : "hidden",
            } as CSSProperties
          }
        >
          <div
            className={styles.stage}
            style={{ width: layout.W, height: layout.H, transform: `scale(${s})` }}
            aria-hidden="true"
          >
            <Scene
              key={`${fit.orientation}-${judgeId}-${themeId}`}
              layout={layout}
              judge={judgeId}
              plaintiffName={pName}
              defendantName={dName}
              plaintiffSpeech={state.filed?.plaintiff.argument ?? ""}
              defendantSpeech={state.filed?.defendant.argument ?? ""}
            />
            <SceneFx layout={layout} judgeName={getJudge(judgeId).name} monologue={state.verdict?.monologue ?? []} />
          </div>

          {state.phase === "FILING" && screen && (
            <TitleScreen
              screen={screen}
              themeId={themeId}
              onTheme={chooseTheme}
              onStart={() => {
                play("start");
                setScreen(null);
              }}
              onHowTo={() => {
                play("page");
                setScreen("howto");
              }}
              onBack={() => {
                play("page");
                setScreen("title");
              }}
            />
          )}

          {state.phase === "FILING" && !screen && (
            <CaseForm
              draft={state.draft}
              style={px(dialogRect)}
              onEdit={(field, value) => dispatch({ type: "EDIT", field, value })}
              onSurprise={() => {
                const sample = pickSample(state.draft.dispute);
                dispatch({ type: "FILL", draft: { ...sample, judge: state.draft.judge } });
              }}
              onSubmit={(input: CaseInput) => {
                setFocusSide(null);
                dispatch({ type: "SUBMIT", input, meta: createCaseMeta() });
              }}
              onFocusSide={setFocusSide}
              focusTitleOnMount={editedFromError}
            />
          )}

          {state.phase === "ERROR" && (
            <ErrorDialog
              judgeName={getJudge(judgeId).name}
              error={state.error}
              errorCode={state.errorCode}
              retryAfterSec={state.retryAfterSec}
              style={errorDialogStyle}
              compact={compactError || fit.cramped}
              pinned={fit.cramped}
              headingRef={errorHeadingRef}
              onRetry={() => dispatch({ type: "RETRY" })}
              onEdit={() => {
                setEditedFromError(true);
                dispatch({ type: "EDIT_CASE" });
              }}
            />
          )}

          {state.phase === "VERDICT" && state.verdict && state.filed && state.meta && (
            <VerdictLayer
              verdict={state.verdict}
              filed={state.filed}
              meta={state.meta}
              headingRef={headingRef}
              onReplay={() => dispatch({ type: "REPLAY" })}
              onNewCase={() => dispatch({ type: "NEW_CASE" })}
            />
          )}
        </div>

        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {announcement}
        </div>
      </main>
    </div>
    </ThemeProvider>
  );
}
