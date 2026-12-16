"use client";

import { useId, useState } from "react";
import { PLATFORMS, composeUrl, platformLabel, sharePlan, shareStatus, type Platform } from "@/lib/socialShare";
import { canCopyImage, copyImage, copyText, openTab } from "@/lib/shareActions";
import { downloadBlob } from "@/lib/exportPng";
import styles from "./Courtroom.module.css";

interface Props {
  id: string;
  /** The ready-made post text. */
  message: string;
  /** The rendered ruling image, made on this device. */
  getPng: () => Promise<Blob>;
  filename: string;
  /** The device can share an image file through its share menu. */
  canShareImage: boolean;
  onShareImage: () => void;
  busy: boolean;
}

/**
 * Share choices for a ruling. Every action starts from a click and works on
 * this device (share menu, clipboard, a saved file, a new tab); nothing is
 * posted until the user posts it on the site they picked.
 */
export function SharePanel({ id, message, getPng, filename, canShareImage, onShareImage, busy }: Props) {
  const [working, setWorking] = useState<Platform | "message" | null>(null);
  const [status, setStatus] = useState("");
  const [blocked, setBlocked] = useState<Platform | null>(null);
  const headingId = useId();
  const messageId = useId();

  async function copyMessage() {
    setWorking("message");
    setBlocked(null);
    setStatus((await copyText(message)) ? "Message copied." : "The message could not be copied. Select it above and copy it.");
    setWorking(null);
  }

  async function post(p: Platform) {
    setWorking(p);
    setStatus("");
    setBlocked(null);
    try {
      const plan = sharePlan(p, canCopyImage());
      const png = await getPng();
      let copied: "image" | "message" | null = null;
      if (plan.copy === "image" && (await copyImage(png))) copied = "image";
      if (plan.copy === "message" && (await copyText(message))) copied = "message";
      // X falls back to a saved image when the image could not be copied.
      const saved = plan.save || (plan.copy === "image" && copied !== "image");
      if (saved) downloadBlob(png, filename);
      const opened = openTab(composeUrl(p, message));
      if (!opened) setBlocked(p);
      setStatus(shareStatus(p, { copied, saved, opened }));
    } catch {
      setStatus("The ruling image could not be prepared. Please try again.");
    } finally {
      setWorking(null);
    }
  }

  const disabled = busy || working !== null;

  return (
    <section id={id} className={`${styles.sharePanel} pixel-box`} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.shareTitle}>
        Share
      </h3>

      <div className={styles.shareBlock}>
        <p className={styles.shareHint} id={messageId}>
          Your post will say:
        </p>
        <p className={styles.shareMessage} aria-describedby={messageId}>
          {message}
        </p>
        <button type="button" className="pixel-btn" onClick={copyMessage} disabled={disabled}>
          {working === "message" ? "Copying…" : "Copy message"}
        </button>
        <p className={styles.shareHint}>The message and the ruling image show the ruling, including both names.</p>
      </div>

      {canShareImage && (
        <div className={styles.shareBlock}>
          <button type="button" className="pixel-btn" data-variant="primary" onClick={onShareImage} disabled={disabled}>
            {busy ? "Preparing…" : "Share image and message"}
          </button>
          <p className={styles.shareHint}>
            Opens your device&apos;s share menu: Instagram, X, WhatsApp and more. Some apps keep only the image; if
            the message is missing, use Copy message and paste it.
          </p>
        </div>
      )}

      <div className={styles.shareBlock}>
        <p className={styles.shareHint}>
          Post from this browser. X opens with the message filled in and the image copied, ready to paste. LinkedIn,
          Facebook and Instagram can&apos;t be filled in by a website, so the message is copied and the image saved for
          you to add.
        </p>
        <div className={styles.shareLinks}>
          {PLATFORMS.map((t) => (
            <button key={t.id} type="button" className="pixel-btn" onClick={() => post(t.id)} disabled={disabled}>
              {working === t.id ? "Preparing…" : t.label}
              <span className="sr-only"> (opens in a new tab)</span>
            </button>
          ))}
        </div>
      </div>

      <p className={styles.shareHint} role="status">
        {status}
      </p>
      {blocked && (
        <a className="pixel-btn" href={composeUrl(blocked, message)} target="_blank" rel="noopener noreferrer">
          Open {platformLabel(blocked)}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
    </section>
  );
}
