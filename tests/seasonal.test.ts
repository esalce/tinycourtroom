import { describe, expect, it } from "vitest";
import * as S from "@/sprites/seasonal";
import { CODES } from "@/sprites/palette";

describe("seasonal sprites", () => {
  const matrices = Object.entries(S).filter(([, v]) => Array.isArray(v)) as [string, readonly string[]][];

  it("exports some sprites", () => {
    expect(matrices.length).toBeGreaterThan(20);
  });

  it.each(matrices)("%s is rectangular and uses known colour codes", (_name, m) => {
    const w = m[0].length;
    for (const row of m) {
      expect(row.length).toBe(w);
      for (const ch of row) {
        if (ch === "." || ch === "h" || ch === "q") continue;
        expect(CODES[ch] ?? S.SEASON_COLORS[ch], `code ${ch}`).toBeTruthy();
      }
    }
  });
});
