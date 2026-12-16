"use client";

import { useEffect, useState } from "react";
import { isMuted, loadMuted, onMutedChange, play, setMuted } from "@/lib/sound";
import styles from "./Courtroom.module.css";

interface Props {
  canSkip: boolean;
  onSkip: () => void;
}

export function SceneControls({ canSkip, onSkip }: Props) {
  const [muted, setMutedState] = useState(true);

  useEffect(() => {
    setMutedState(loadMuted());
    const off = onMutedChange(setMutedState);
    return () => {
      off();
    };
  }, []);

  return (
    <header className={styles.header}>
      <p className={styles.brand}>
        <span aria-hidden="true">⚖ </span>Tiny Courtroom
      </p>
      <div className={styles.controls}>
        <button
          type="button"
          className="pixel-btn"
          data-variant="ghost"
          aria-pressed={!muted}
          onClick={() => {
            const next = !isMuted();
            setMuted(next);
            if (!next) play("blip");
          }}
        >
          <span aria-hidden="true">{muted ? "♪ off" : "♪ on"}</span>
          <span className="sr-only">Sound effects</span>
        </button>
        <button
          type="button"
          className="pixel-btn"
          data-variant="primary"
          onClick={onSkip}
          disabled={!canSkip}
          aria-label="Skip animation"
        >
          Skip ▸▸
        </button>
      </div>
    </header>
  );
}
