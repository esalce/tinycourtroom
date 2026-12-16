"use client";

import { useEffect, useId, useRef, useState, type Ref } from "react";
import { VerdictDocument } from "./VerdictDocument";
import { SharePanel } from "./SharePanel";
import type { CaseMeta } from "@/lib/caseMachine";
import type { CaseInput, Verdict } from "@/lib/schema";
import { getJudge } from "@/lib/judges";
import { shareMessage } from "@/lib/socialShare";
import { canShareFiles, downloadBlob, renderVerdictPng, rulingFilename } from "@/lib/exportPng";
import styles from "./Courtroom.module.css";

interface Props {
  verdict: Verdict;
  filed: CaseInput;
  meta: CaseMeta;
  headingRef: Ref<HTMLHeadingElement>;
  onReplay: () => void;
  onNewCase: () => void;
}

export function VerdictLayer({ verdict, filed, meta, headingRef, onReplay, onNewCase }: Props) {
  const exportRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<"save" | "share" | null>(null);
  const [shareable, setShareable] = useState(false);
  const [notice, setNotice] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const sharePanelId = useId();

  const pngRef = useRef<Promise<Blob> | null>(null);
  const message = shareMessage(verdict.headline);
  const filename = rulingFilename(meta.caseNumber);

  useEffect(() => setShareable(canShareFiles()), []);

  /** The ruling image, rendered once on this device and reused; a failed render is retried next time. */
  function rulingPng(): Promise<Blob> {
    if (!pngRef.current) {
      if (!exportRef.current) return Promise.reject(new Error("Nothing to export."));
      const p = renderVerdictPng(exportRef.current);
      pngRef.current = p;
      p.catch(() => {
        if (pngRef.current === p) pngRef.current = null;
      });
    }
    return pngRef.current;
  }

  // Render ahead when the share panel opens, so a click can open a new tab
  // while the browser still counts it as the user's own action.
  useEffect(() => {
    if (shareOpen) rulingPng().catch(() => {});
  }, [shareOpen]);

  async function save() {
    setBusy("save");
    setNotice("");
    try {
      downloadBlob(await rulingPng(), filename);
      setNotice("Ruling saved.");
    } catch {
      setNotice("The ruling could not be saved. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function share() {
    setBusy("share");
    setNotice("");
    try {
      const blob = await rulingPng();
      const file = new File([blob], filename, { type: "image/png" });
      await navigator.share({
        files: [file],
        title: "A ruling from the Tiny Court of Petty Disputes",
        text: message,
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setNotice("Sharing did not work here. Try saving the ruling instead.");
      }
    } finally {
      setBusy(null);
    }
  }

  if (verdict.outOfJurisdiction) {
    return (
      <div className={styles.docLayer} data-a="docLayer">
        <section className={`${styles.calmNote} pixel-box`} data-a="calmNote" aria-labelledby="verdict-heading">
          <h2 id="verdict-heading" ref={headingRef} tabIndex={-1} className={styles.dialogTitle}>
            Outside this court&apos;s jurisdiction
          </h2>
          <p>{verdict.jurisdictionNote}</p>
          <p className={styles.calmSign}>— {getJudge(filed.judge).name}</p>
          <div className={styles.dialogActions}>
            <button type="button" className="pixel-btn" data-variant="primary" onClick={onNewCase}>
              New case
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={styles.docLayer} data-a="docLayer">
      <VerdictDocument verdict={verdict} filed={filed} meta={meta} variant="live" headingRef={headingRef} />

      <div className={styles.docActions}>
        <button type="button" className="pixel-btn" data-variant="primary" onClick={save} disabled={!!busy}>
          {busy === "save" ? "Saving…" : "Save the ruling"}
        </button>
        <button
          type="button"
          className="pixel-btn"
          aria-expanded={shareOpen}
          aria-controls={sharePanelId}
          onClick={() => setShareOpen((o) => !o)}
          disabled={!!busy}
        >
          Share
        </button>
        <button type="button" className="pixel-btn" onClick={onReplay} disabled={!!busy}>
          Replay the trial
        </button>
        <button type="button" className="pixel-btn" data-variant="ghost" onClick={onNewCase} disabled={!!busy}>
          New case
        </button>
      </div>
      {shareOpen && (
        <SharePanel
          id={sharePanelId}
          message={message}
          getPng={rulingPng}
          filename={filename}
          canShareImage={shareable}
          onShareImage={share}
          busy={busy === "share"}
        />
      )}
      <p className={styles.docNotice} role="status">
        {notice}
      </p>

      {/* Static, off-screen copy used for the PNG so nothing is caught mid-animation. */}
      <div className={styles.exportHost} aria-hidden="true">
        <div ref={exportRef} className={styles.exportFrame}>
          <VerdictDocument verdict={verdict} filed={filed} meta={meta} variant="export" />
        </div>
      </div>
    </div>
  );
}
