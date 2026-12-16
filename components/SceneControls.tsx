"use client";

import { useEffect, useState, type ReactNode } from "react";
import { isMuted, loadMuted, onMutedChange, play, setMuted } from "@/lib/sound";
import { THEME_IDS, THEMES, type ThemeId } from "@/lib/themes";
import styles from "./Courtroom.module.css";

interface Props {
  canSkip: boolean;
  onSkip: () => void;
  status: ReactNode;
  themeId: ThemeId;
  onTheme: (id: ThemeId) => void;
  /** Return to the title screen; only offered while filing. */
  onHome?: () => void;
}

export function SceneControls({ canSkip, onSkip, status, themeId, onTheme, onHome }: Props) {
  return (
    <header className={styles.header}>
      {onHome ? (
        <button type="button" className={styles.brand} onClick={onHome} aria-label="Tiny Courtroom: back to the title screen">
          <span aria-hidden="true">⚖ </span>
          <span className={styles.brandText}>Tiny Courtroom</span>
        </button>
      ) : (
        <p className={styles.brand}>
          <span aria-hidden="true">⚖ </span>
          <span className={styles.brandText}>Tiny Courtroom</span>
        </p>
      )}
      <p className={styles.status} aria-hidden="true">
        {status}
      </p>
      <div className={styles.controls}>
        <label className={styles.themeSelect}>
          <span className="sr-only">Season theme</span>
          <select value={themeId} onChange={(e) => onTheme(e.target.value as ThemeId)}>
            {THEME_IDS.map((id) => (
              <option key={id} value={id}>
                {id === "disco" ? "Surprise: Disco" : THEMES[id].name.split(" ")[0]}
              </option>
            ))}
          </select>
        </label>
        <SoundToggle />
        <FullscreenToggle />
        <button
          type="button"
          className="pixel-btn"
          data-variant="primary"
          onClick={onSkip}
          disabled={!canSkip}
          aria-label="Skip animation"
        >
          <span className={styles.skipWord}>Skip </span>▸▸
        </button>
      </div>
    </header>
  );
}

export function SoundToggle({ showLabel = false, onTitle = false }: { showLabel?: boolean; onTitle?: boolean }) {
  const [muted, setMutedState] = useState(true);

  useEffect(() => {
    setMutedState(loadMuted());
    const off = onMutedChange(setMutedState);
    return () => {
      off();
    };
  }, []);

  return (
    <button
      type="button"
      className="pixel-btn"
      data-variant="ghost"
      aria-pressed={!muted}
      onClick={() => {
        const next = !isMuted();
        setMuted(next);
        if (!next) play(onTitle ? "title" : "blip");
      }}
    >
      <span aria-hidden="true">{muted ? "♪ off" : "♪ on"}</span>
      {showLabel ? <span aria-hidden="true">{muted ? "· tap for jingles" : ""}</span> : null}
      <span className="sr-only">Sound and music</span>
    </button>
  );
}

function FullscreenToggle() {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);
  useEffect(() => {
    setSupported(!!document.fullscreenEnabled);
    const sync = () => setOn(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  if (!supported) return null;
  return (
    <button
      type="button"
      className={`pixel-btn ${styles.fsBtn}`}
      data-variant="ghost"
      aria-pressed={on}
      onClick={() => {
        const req = document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen();
        req?.catch(() => setSupported(false));
      }}
    >
      <svg width="14" height="14" viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true" fill="currentColor">
        {on ? (
          <path d="M2 0h1v3H0V2h2zM4 0h1v2h2v1H4zM0 4h3v3H2V5H0zM4 4h3v1H5v2H4z" />
        ) : (
          <path d="M0 0h3v1H1v2H0zM4 0h3v3H6V1H4zM0 4h1v2h2v1H0zM6 4h1v3H4V6h2z" />
        )}
      </svg>
      <span className="sr-only">{on ? "Exit full screen" : "Full screen"}</span>
    </button>
  );
}
