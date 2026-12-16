"use client";

import { useEffect, useRef } from "react";
import { PixelSprite } from "./PixelSprite";
import { GAVEL, JUDGE_SPRITES, PAPER } from "@/sprites/characters";
import { getJudge, JUDGE_IDS } from "@/lib/judges";
import { THEME_IDS, THEMES, type ThemeId } from "@/lib/themes";
import { SoundToggle } from "./SceneControls";
import { SupportLink } from "./SupportLink";
import styles from "./TitleScreen.module.css";

export type Screen = "title" | "howto";

interface Props {
  screen: Screen;
  themeId: ThemeId;
  onTheme: (id: ThemeId) => void;
  onStart: () => void;
  onHowTo: () => void;
  onBack: () => void;
}

/** Title and how-to-play screens, laid over the idle courtroom. */
export function TitleScreen({ screen, themeId, onTheme, onStart, onHowTo, onBack }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [screen]);

  return (
    <div className={styles.overlay}>
      {screen === "title" ? (
        <section className={`${styles.card} pixel-box`} aria-labelledby="title-heading">
          <h1 id="title-heading" ref={headingRef} tabIndex={-1} className={styles.logo}>
            <span>Tiny</span> <span>Courtroom</span>
          </h1>
          <p className={styles.tagline}>Petty disputes. Tiny judges. Extremely binding rulings.</p>

          <div className={styles.primary}>
            <button type="button" className={`pixel-btn ${styles.start}`} data-variant="primary" onClick={onStart}>
              Start ▸
            </button>
            <button type="button" className="pixel-btn" onClick={onHowTo}>
              How to play
            </button>
          </div>

          <ThemePicker value={themeId} onChange={onTheme} />

          <div className={styles.footerRow}>
            <SoundToggle showLabel onTitle />
            <p className={styles.fine}>Not a real court. Extremely binding anyway.</p>
          </div>
          <SupportLink />
        </section>
      ) : (
        <section className={`${styles.card} ${styles.howto} pixel-box`} aria-labelledby="howto-heading">
          <h2 id="howto-heading" ref={headingRef} tabIndex={-1} className={styles.heading}>
            How to play
          </h2>
          <ol className={styles.steps}>
            <li>
              <Icon><PixelSprite matrix={PAPER} px={4} /></Icon>
              <div>
                <h3>File your dispute</h3>
                <p>
                  Name the petty crime, the two people arguing, and each side of the story. Out of ideas? Press{" "}
                  <b>Surprise me</b> for a sample case.
                </p>
              </div>
            </li>
            <li>
              <Icon><PixelSprite matrix={JUDGE_SPRITES.biscuit.body} px={2} /></Icon>
              <div>
                <h3>Pick your judge</h3>
                <ul className={styles.judges}>
                  {JUDGE_IDS.map((id) => {
                    const j = getJudge(id);
                    return (
                      <li key={id}>
                        <b>{j.name}</b>, {j.role} ({j.species.toLowerCase()}): {j.blurb}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
            <li>
              <Icon><span className={styles.rise}>ALL<br />RISE</span></Icon>
              <div>
                <h3>All rise</h3>
                <p>
                  Watch the trial: both sides plead, someone objects, the judge deliberates. Press <b>Skip</b> any
                  time to jump ahead.
                </p>
              </div>
            </li>
            <li>
              <Icon><PixelSprite matrix={GAVEL} px={3} /></Icon>
              <div>
                <h3>Hear the verdict</h3>
                <p>The judge explains their reasoning from the bench, then the gavel falls: the defendant is found guilty or not guilty, or both parties are found guilty. The written ruling shows every consideration, and any bias the judge admits to. Save it, share it, or replay the trial.</p>
              </div>
            </li>
          </ol>
          <p className={styles.tip}>Tip: change the season any time from the menu at the top. Turn on sound for the jingles.</p>
          <div className={styles.primary}>
            <button type="button" className="pixel-btn" onClick={onBack}>
              ◂ Back
            </button>
            <button type="button" className={`pixel-btn ${styles.start}`} data-variant="primary" onClick={onStart}>
              Start ▸
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <span className={styles.icon} aria-hidden="true">
      {children}
    </span>
  );
}

export function ThemePicker({ value, onChange }: { value: ThemeId; onChange: (id: ThemeId) => void }) {
  return (
    <fieldset className={styles.picker}>
      <legend>Pick a season</legend>
      <div className={styles.swatches}>
        {THEME_IDS.map((id) => {
          const t = THEMES[id];
          return (
            <label key={id} className={styles.swatch} data-checked={value === id}>
              <input
                type="radio"
                name="tc-theme"
                value={id}
                checked={value === id}
                onChange={() => onChange(id)}
                className="sr-only"
              />
              <span className={styles.chip} aria-hidden="true">
                <i style={{ background: t.room.wall }} />
                <i style={{ background: t.room.flagA }} />
                <i style={{ background: t.room.rug }} />
                <i style={{ background: t.room.flagB }} />
              </span>
              <span className={styles.swatchName}>{id === "disco" ? "Surprise!" : t.name.split(" ")[0]}</span>
            </label>
          );
        })}
      </div>
      <p className={styles.blurb} aria-live="polite">
        <b>{THEMES[value].name}.</b> {THEMES[value].blurb}
      </p>
    </fieldset>
  );
}
