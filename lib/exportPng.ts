import { toBlob } from "html-to-image";

export const EXPORT_WIDTH = 1080;
export const EXPORT_HEIGHT = 1350;

/**
 * Shrink the text inside a fixed-size, static export copy until nothing
 * overflows. Expects the node to contain an element with [data-fit].
 */
export function fitToBox(root: HTMLElement, min = 0.55): number {
  const doc = root.querySelector<HTMLElement>("article") ?? root;
  const inner = root.querySelector<HTMLElement>("[data-fit]");
  if (!inner) return 1;
  let lo = min;
  let hi = 1;
  const fits = (f: number) => {
    doc.style.setProperty("--fit", String(f));
    return inner.scrollHeight <= doc.clientHeight - 2;
  };
  if (fits(1)) return 1;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  doc.style.setProperty("--fit", String(lo));
  return lo;
}

/** Render the off-screen static copy of the ruling to a 1080x1350 PNG. */
export async function renderVerdictPng(node: HTMLElement): Promise<Blob> {
  await document.fonts.ready;
  fitToBox(node);
  // Render twice: the first pass warms html-to-image's font and image caches (notably on Safari).
  const opts = {
    width: EXPORT_WIDTH,
    height: EXPORT_HEIGHT,
    pixelRatio: 1,
    cacheBust: true,
    backgroundColor: "#2B1B3D",
    style: { position: "static", left: "0", top: "0", transform: "none" },
  };
  await toBlob(node, opts).catch(() => null);
  const blob = await toBlob(node, opts);
  if (!blob) throw new Error("Could not render the ruling.");
  return blob;
}

export function rulingFilename(caseNumber: string) {
  return `tiny-court-ruling-${caseNumber.toLowerCase()}.png`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function canShareFiles(): boolean {
  try {
    if (typeof navigator === "undefined" || !navigator.canShare) return false;
    const probe = new File([new Blob(["x"], { type: "image/png" })], "probe.png", { type: "image/png" });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}
