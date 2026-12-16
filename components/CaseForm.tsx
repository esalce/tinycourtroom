"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { PixelSprite } from "./PixelSprite";
import { JUDGE_IDS, JUDGES } from "@/lib/judges";
import { LIMITS, validateDraft, type CaseInput, type FieldErrors, type FormDraft, type FormField } from "@/lib/schema";
import { JUDGE_SPRITES } from "@/sprites/characters";
import styles from "./CaseForm.module.css";

/** Shown under the form's title, before any details are typed. In live mode the filing goes to Anthropic's API to be judged. */
export const AI_NOTICE =
  "Cases may be sent to Anthropic for AI processing. Use first names or nicknames, and leave out sensitive or personal details.";

interface Props {
  draft: FormDraft;
  style?: CSSProperties;
  onEdit: (field: FormField, value: string) => void;
  onSurprise: () => void;
  onSubmit: (input: CaseInput) => void;
  onFocusSide: (side: "plaintiff" | "defendant" | null) => void;
  /**
   * Focus the form's title when it first appears, e.g. after "Edit the case",
   * so keyboard and screen-reader users land at the top of their case rather
   * than on the page body. Read once, on mount: later renders never move focus.
   */
  focusTitleOnMount?: boolean;
}

/**
 * Scroll a focused field fully into view; browsers stop once any part shows.
 * A judge's radio button is a hidden 1px input, so its whole card is revealed.
 */
export function revealField(el: HTMLElement) {
  const target = el instanceof HTMLInputElement && el.type === "radio" ? (el.closest("label") ?? el) : el;
  target.scrollIntoView({ block: "nearest", inline: "nearest" });
}

const ORDER: FormField[] = [
  "dispute",
  "plaintiffName",
  "plaintiffArgument",
  "defendantName",
  "defendantArgument",
  "judge",
];

export function CaseForm({ draft, style, onEdit, onSurprise, onSubmit, onFocusSide, focusTitleOnMount = false }: Props) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<FormField, boolean>>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const focusTitle = useRef(focusTitleOnMount);

  useEffect(() => {
    if (!focusTitle.current || !titleRef.current) return;
    titleRef.current.focus({ preventScroll: true });
    revealField(titleRef.current);
  }, []);

  // When an on-screen keyboard opens it shrinks the viewport after focus:
  // bring the field being typed in back into full view.
  useEffect(() => {
    const vv = window.visualViewport;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      // Wait for the stage to re-fit to the new size before scrolling.
      clearTimeout(timer);
      timer = setTimeout(() => {
        const el = document.activeElement;
        if (el instanceof HTMLElement && formRef.current?.contains(el) && el.matches("input, textarea")) revealField(el);
      }, 120);
    };
    vv?.addEventListener("resize", onResize);
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(timer);
      vv?.removeEventListener("resize", onResize);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const shownErrors: FieldErrors = {};
  const live = validateDraft(draft);
  for (const f of ORDER) {
    if (errors[f] && !live.ok && live.errors[f]) shownErrors[f] = live.errors[f];
    else if (touched[f] && !live.ok && live.errors[f]) shownErrors[f] = live.errors[f];
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const result = validateDraft(draft);
    if (!result.ok) {
      setErrors(result.errors);
      const first = ORDER.find((f) => result.errors[f]);
      if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setErrors({});
    onSubmit(result.input);
  }

  function blur(field: FormField) {
    if (draft[field].length > 0) setTouched((t) => ({ ...t, [field]: true }));
    onFocusSide(null);
  }

  const field = (
    name: Exclude<FormField, "judge">,
    label: string,
    opts: { max: number; multiline?: boolean; placeholder?: string; side?: "plaintiff" | "defendant" },
  ) => {
    const value = draft[name];
    const err = shownErrors[name];
    const counterId = `${id}-${name}-count`;
    const errId = `${id}-${name}-err`;
    const common = {
      id: `${id}-${name}`,
      name,
      value,
      maxLength: opts.max,
      placeholder: opts.placeholder,
      "aria-invalid": err ? true : undefined,
      "aria-describedby": err ? `${errId} ${counterId}` : counterId,
      onChange: (e: { target: { value: string } }) => onEdit(name, e.target.value),
      onFocus: (e: { currentTarget: HTMLElement }) => {
        onFocusSide(opts.side ?? null);
        revealField(e.currentTarget);
      },
      onBlur: () => blur(name),
      className: styles.input,
      required: true,
    };
    const nearLimit = value.length > opts.max * 0.9;
    return (
      <div className={styles.field}>
        <div className={styles.labelRow}>
          <label htmlFor={common.id} className={styles.label}>
            {label}
          </label>
          <span id={counterId} className={styles.counter} data-near={nearLimit || undefined}>
            <span className="sr-only">Characters used: </span>
            {value.length}/{opts.max}
          </span>
        </div>
        {opts.multiline ? <textarea rows={3} {...common} /> : <input type="text" autoComplete="off" {...common} />}
        {err && (
          <p id={errId} className={styles.error}>
            {err}
          </p>
        )}
      </div>
    );
  };

  return (
    <form ref={formRef} className={`${styles.dialog} pixel-box`} style={style} onSubmit={handleSubmit} noValidate aria-labelledby={`${id}-title`}>
      <div className={styles.scroll}>
        <h1 id={`${id}-title`} ref={titleRef} tabIndex={-1} className={styles.title}>
          File a Case
        </h1>
        <p className={styles.subtitle}>The Tiny Court of Petty Disputes is now accepting grievances.</p>
        <p id={`${id}-ai-notice`} className={styles.notice}>
          {AI_NOTICE}
        </p>

        {field("dispute", "The dispute", { max: LIMITS.dispute.max, placeholder: "Who ate the last dumpling" })}

        <fieldset className={styles.party} data-side="plaintiff">
          <legend className={styles.legend}>Plaintiff</legend>
          {field("plaintiffName", "Plaintiff name", { max: LIMITS.name.max, side: "plaintiff", placeholder: "Eddie" })}
          {field("plaintiffArgument", "Plaintiff's side", {
            max: LIMITS.argument.max,
            multiline: true,
            side: "plaintiff",
            placeholder: "I was saving it for after my shower…",
          })}
        </fieldset>

        <fieldset className={styles.party} data-side="defendant">
          <legend className={styles.legend}>Defendant</legend>
          {field("defendantName", "Defendant name", { max: LIMITS.name.max, side: "defendant", placeholder: "Sam" })}
          {field("defendantArgument", "Defendant's side", {
            max: LIMITS.argument.max,
            multiline: true,
            side: "defendant",
            placeholder: "Unclaimed food is community property after thirty minutes…",
          })}
        </fieldset>

        <fieldset className={styles.judges}>
          <legend className={styles.legend}>Presiding judge</legend>
          <div className={styles.judgeGrid}>
            {JUDGE_IDS.map((jid) => {
              const j = JUDGES[jid];
              const sprite = JUDGE_SPRITES[jid];
              return (
                <label key={jid} className={styles.judgeCard} data-checked={draft.judge === jid || undefined}>
                  <input
                    type="radio"
                    name="judge"
                    value={jid}
                    checked={draft.judge === jid}
                    onChange={() => onEdit("judge", jid)}
                    onFocus={(e) => revealField(e.currentTarget)}
                    className={styles.radio}
                  />
                  <span className={styles.judgeFace} aria-hidden="true">
                    <PixelSprite matrix={sprite.body.slice(0, 14)} px={2} style={{ position: "relative" }} />
                    <PixelSprite matrix={sprite.eyes} px={2} y={sprite.eyesY * 2} />
                  </span>
                  <span className={styles.judgeText}>
                    <span className={styles.judgeName}>{j.name}</span>
                    <span className={styles.judgeBlurb}>
                      {j.species}. {j.blurb}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      <div className={styles.actions}>
        <button type="button" className="pixel-btn" data-variant="ghost" onClick={() => { setErrors({}); setTouched({}); onSurprise(); }}>
          Surprise me
        </button>
        <button type="submit" className="pixel-btn" data-variant="primary" aria-describedby={`${id}-ai-notice`}>
          All rise
        </button>
      </div>
    </form>
  );
}
