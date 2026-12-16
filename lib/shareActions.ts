/** Browser-only helpers for sharing. Each returns false instead of throwing. */

type ClipboardItemStatic = typeof ClipboardItem & { supports?: (type: string) => boolean };

export function canCopyImage(): boolean {
  try {
    if (typeof window === "undefined" || typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) return false;
    const supports = (ClipboardItem as ClipboardItemStatic).supports;
    return typeof supports === "function" ? supports("image/png") : true;
  } catch {
    return false;
  }
}

export async function copyImage(png: Blob): Promise<boolean> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return true;
  } catch {
    return false;
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Open a site in a new tab and cut its link back to this page. Returns false
 * when the browser blocked the tab, so the caller can offer a plain link.
 */
export function openTab(url: string): boolean {
  const w = window.open(url, "_blank");
  if (!w) return false;
  try {
    w.opener = null;
  } catch {
    // Some browsers already detach it.
  }
  return true;
}
