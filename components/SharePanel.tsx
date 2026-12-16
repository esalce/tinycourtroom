"use client";

import { useId, useState } from "react";
import { LINK_TARGETS, shareLinkUrl } from "@/lib/socialShare";
import styles from "./Courtroom.module.css";

interface Props {
  id: string;
  headline: string;
  /** The device can share an image file through its share sheet. */
  canShareImage: boolean;
  onShareImage: () => void;
  busy: boolean;
}

/**
 * Share choices for a ruling. Everything is user-initiated: the image goes
 * through the device's own share sheet, and the social links open each site's
 * share page in a new tab, where the user decides whether to post.
 */
export function SharePanel({ id, headline, canShareImage, onShareImage, busy }: Props) {
  const [withHeadline, setWithHeadline] = useState(false);
  const headingId = useId();
  const checkId = useId();

  return (
    <section id={id} className={`${styles.sharePanel} pixel-box`} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.shareTitle}>
        Share
      </h3>

      {canShareImage && (
        <div className={styles.shareBlock}>
          <button type="button" className="pixel-btn" data-variant="primary" onClick={onShareImage} disabled={busy}>
            {busy ? "Preparing…" : "Share the ruling image"}
          </button>
          <p className={styles.shareHint}>
            Opens your device&apos;s share menu. The image shows the whole ruling, including both names and
            arguments.
          </p>
        </div>
      )}

      <div className={styles.shareBlock}>
        <p className={styles.shareHint}>
          Post a link to Tiny Courtroom. The link preview shows the court, not your ruling; to show the ruling, save
          it and attach the image.
        </p>
        <label className={styles.shareCheck} htmlFor={checkId}>
          <input id={checkId} type="checkbox" checked={withHeadline} onChange={(e) => setWithHeadline(e.target.checked)} />
          Add the ruling&apos;s headline to the X post (it may name you both)
        </label>
        <div className={styles.shareLinks}>
          {LINK_TARGETS.map((t) => (
            <a
              key={t.id}
              className="pixel-btn"
              href={shareLinkUrl(t.id, { headline: t.id === "x" && withHeadline ? headline : null })}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.label}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ))}
        </div>
      </div>

      <p className={styles.shareHint}>
        <strong>Instagram</strong> has no way to post from a website.{" "}
        {canShareImage
          ? "Use “Share the ruling image” and pick Instagram if your device lists it, or save the ruling and post the image from the Instagram app."
          : "Save the ruling, then post the image from the Instagram app."}
      </p>
    </section>
  );
}
