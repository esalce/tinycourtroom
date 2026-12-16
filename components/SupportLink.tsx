import styles from "./SupportLink.module.css";

export const SUPPORT_URL = "https://buymeacoffee.com/esalce";

/**
 * A small tip link on the title screen. A plain link with visible text, so it
 * works without JavaScript and needs no third-party script or widget.
 */
export function SupportLink() {
  return (
    <a className={styles.link} href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">
      <span aria-hidden="true">☕ </span>
      Buy me a coffee
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
