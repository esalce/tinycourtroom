import { EMPTY_DRAFT, type CaseInput, type FormDraft, type FormField, type Verdict, type ApiErrorCode } from "./schema";

export type Phase = "FILING" | "IN_SESSION" | "DELIBERATING" | "VERDICT" | "ERROR";

export interface CaseMeta {
  caseNumber: string;
  filedOn: string;
}

export interface CaseState {
  phase: Phase;
  draft: FormDraft;
  /** The validated case currently before the court. */
  filed: CaseInput | null;
  meta: CaseMeta | null;
  verdict: Verdict | null;
  error: string | null;
  /** The API's error code, when the server sent one, to pick the recovery copy. */
  errorCode: ApiErrorCode | null;
  /** The server's Retry-After in seconds, when sent. */
  retryAfterSec: number | null;
  /** Increments for every API request. Stale responses are ignored. */
  requestId: number;
  /** Increments for every run of the trial animation (including replays). */
  runId: number;
  /** True when the current run replays a verdict without calling the API. */
  replay: boolean;
}

export type CaseAction =
  | { type: "EDIT"; field: FormField; value: string }
  | { type: "FILL"; draft: FormDraft }
  | { type: "SUBMIT"; input: CaseInput; meta: CaseMeta }
  | { type: "VERDICT_RECEIVED"; requestId: number; verdict: Verdict }
  | { type: "REQUEST_FAILED"; requestId: number; message: string; code?: ApiErrorCode | null; retryAfterSec?: number | null }
  | { type: "TRIAL_DONE" }
  | { type: "DELIBERATION_DONE" }
  | { type: "RETRY" }
  | { type: "EDIT_CASE" }
  | { type: "REPLAY" }
  | { type: "NEW_CASE" };

export const initialCaseState: CaseState = {
  phase: "FILING",
  draft: EMPTY_DRAFT,
  filed: null,
  meta: null,
  verdict: null,
  error: null,
  errorCode: null,
  retryAfterSec: null,
  requestId: 0,
  runId: 0,
  replay: false,
};

export function caseReducer(state: CaseState, action: CaseAction): CaseState {
  switch (action.type) {
    case "EDIT":
      if (state.phase !== "FILING") return state;
      return { ...state, draft: { ...state.draft, [action.field]: action.value } };

    case "FILL":
      if (state.phase !== "FILING") return state;
      return { ...state, draft: { ...action.draft } };

    case "SUBMIT":
      if (state.phase !== "FILING") return state;
      return {
        ...state,
        phase: "IN_SESSION",
        filed: action.input,
        meta: action.meta,
        verdict: null,
        error: null, errorCode: null, retryAfterSec: null,
        requestId: state.requestId + 1,
        runId: state.runId + 1,
        replay: false,
      };

    case "VERDICT_RECEIVED":
      if (action.requestId !== state.requestId) return state;
      if (state.phase !== "IN_SESSION" && state.phase !== "DELIBERATING") return state;
      return { ...state, verdict: action.verdict, error: null, errorCode: null, retryAfterSec: null };

    case "REQUEST_FAILED":
      if (action.requestId !== state.requestId) return state;
      if (state.phase !== "IN_SESSION" && state.phase !== "DELIBERATING") return state;
      return { ...state, error: action.message, errorCode: action.code ?? null, retryAfterSec: action.retryAfterSec ?? null };

    case "TRIAL_DONE":
      if (state.phase !== "IN_SESSION") return state;
      // A failure that arrived during the opening goes straight to ERROR.
      if (state.error) return { ...state, phase: "ERROR" };
      return { ...state, phase: "DELIBERATING" };

    case "DELIBERATION_DONE":
      if (state.phase !== "DELIBERATING") return state;
      if (state.verdict) return { ...state, phase: "VERDICT" };
      if (state.error) return { ...state, phase: "ERROR" };
      return state; // still waiting: keep deliberating

    case "RETRY":
      if (state.phase !== "ERROR" || !state.filed) return state;
      return {
        ...state,
        phase: "DELIBERATING",
        error: null, errorCode: null, retryAfterSec: null,
        verdict: null,
        requestId: state.requestId + 1,
        replay: false,
      };

    case "EDIT_CASE":
      if (state.phase !== "ERROR") return state;
      return { ...state, phase: "FILING", error: null, errorCode: null, retryAfterSec: null, verdict: null };

    case "REPLAY":
      if (state.phase !== "VERDICT" || !state.verdict) return state;
      return { ...state, phase: "IN_SESSION", runId: state.runId + 1, replay: true };

    case "NEW_CASE":
      if (state.phase !== "VERDICT" && state.phase !== "ERROR") return state;
      return {
        ...initialCaseState,
        draft: { ...EMPTY_DRAFT, judge: state.draft.judge },
        requestId: state.requestId,
        runId: state.runId,
      };

    default:
      return state;
  }
}

/** Case number and filing date are generated in code, never by the AI. */
export function createCaseMeta(now: Date = new Date(), rand: () => number = Math.random): CaseMeta {
  const serial = String(Math.floor(rand() * 100000)).padStart(5, "0");
  return {
    caseNumber: `TC-${now.getFullYear()}-${serial}`,
    filedOn: now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
  };
}
