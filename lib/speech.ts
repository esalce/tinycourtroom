export const SPEECH_LIMIT = 120;

/** Long arguments trail off, as if the judge cut the speaker off. */
export function toSpeech(argument: string, limit = SPEECH_LIMIT): { text: string; cutOff: boolean } {
  const t = argument.replace(/\s+/g, " ").trim();
  if (t.length <= limit + 10) return { text: t, cutOff: false };
  const slice = t.slice(0, limit);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = (lastSpace > limit * 0.7 ? slice.slice(0, lastSpace) : slice).replace(/[\s,;:.]+$/, "");
  return { text: `${cut}—`, cutOff: true };
}
