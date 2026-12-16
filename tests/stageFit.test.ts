import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fitStage, shouldRefit } from "@/components/layout";

describe("keeping the stage still while typing on a phone", () => {
  it("shows why: a phone's keyboard leaves a wide, short space, which picks the landscape layout", () => {
    // 390px-wide phone: the space before the keyboard, and with it open.
    expect(fitStage(374, 580).orientation).toBe("portrait");
    expect(fitStage(374, 232).orientation).toBe("landscape");
  });

  it("keeps the fit while typing on a touch screen if the width is unchanged", () => {
    expect(shouldRefit(true, 390, 390)).toBe(false);
  });

  it("re-fits when not typing, on the first fit, and when the phone is turned", () => {
    expect(shouldRefit(false, 390, 390)).toBe(true);
    expect(shouldRefit(true, null, 390)).toBe(true);
    expect(shouldRefit(true, 390, 844)).toBe(true);
  });

  it("is wired into the stage fitting, with a re-fit once focus leaves a field", () => {
    const src = readFileSync("components/Courtroom.tsx", "utf8");
    expect(src).toContain("if (!shouldRefit(typingOnTouch(), fittedWidth.current, vw)) return;");
    expect(src).toContain('document.addEventListener("focusout", afterTyping);');
    expect(src).toContain('document.removeEventListener("focusout", afterTyping);');
    expect(src).toContain('window.matchMedia("(pointer: coarse)").matches');
  });
});
