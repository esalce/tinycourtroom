import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AI_NOTICE, CaseForm } from "@/components/CaseForm";
import { EMPTY_DRAFT } from "@/lib/schema";
import { buildUserMessage } from "@/lib/prompt";

const html = renderToStaticMarkup(
  createElement(CaseForm, { draft: EMPTY_DRAFT, onEdit() {}, onSurprise() {}, onSubmit() {}, onFocusSide() {} }),
);

describe("AI-processing notice on the filing form", () => {
  it("says who may process the case and what to leave out", () => {
    expect(AI_NOTICE).toBe(
      "Cases may be sent to Anthropic for AI processing. Use first names or nicknames, and leave out sensitive or personal details.",
    );
  });

  it("makes no claim about storage or retention", () => {
    expect(AI_NOTICE).not.toMatch(/stor|retain|retention|delet|kept|save|days|never|private|secure|train/i);
  });

  it("is visible text, shown before the first field and the submit button", () => {
    const notice = html.indexOf(AI_NOTICE);
    expect(notice).toBeGreaterThan(-1);
    expect(notice).toBeLessThan(html.indexOf("<input"));
    expect(notice).toBeLessThan(html.indexOf("<textarea"));
    expect(notice).toBeLessThan(html.indexOf('type="submit"'));
    const tag = html.slice(html.lastIndexOf("<p", notice), notice);
    expect(tag).not.toMatch(/sr-only|aria-hidden|hidden/);
  });

  it("is read with the submit button by screen readers", () => {
    const id = html.match(/<p id="([^"]+)"[^>]*>Cases may be sent to Anthropic/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toMatch(new RegExp(`<button type="submit"[^>]*aria-describedby="${id}"`));
  });

  it("is accurate: in live mode the filing itself goes to the model", () => {
    const filing = {
      dispute: "Which movie to watch",
      plaintiff: { name: "Maya", argument: "We agreed to alternate picks." },
      defendant: { name: "Jules", argument: "It is my birthday this week." },
      judge: "biscuit" as const,
    };
    const sent = buildUserMessage(filing);
    for (const text of [filing.dispute, filing.plaintiff.name, filing.plaintiff.argument, filing.defendant.argument]) {
      expect(sent).toContain(text);
    }
  });

  it("is a readable size, and sits in the scrolling form, not the fixed button bar", () => {
    const css = readFileSync(new URL("../components/CaseForm.module.css", import.meta.url), "utf8");
    const rule = css.match(/\.notice\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(Number(rule.match(/font-size:\s*(\d+)px/)?.[1])).toBeGreaterThanOrEqual(14);
    const scroll = html.search(/class="[^"]*\bscroll\b|class="_scroll_/);
    const actions = html.search(/class="_actions_|class="[^"]*\bactions\b/);
    const notice = html.indexOf(AI_NOTICE);
    expect(scroll).toBeGreaterThan(-1);
    expect(actions).toBeGreaterThan(scroll);
    expect(notice).toBeGreaterThan(scroll);
    expect(notice).toBeLessThan(actions);
  });
});

describe("no field hides behind the button bar on small screens", () => {
  const css = readFileSync(new URL("../components/CaseForm.module.css", import.meta.url), "utf8");
  const source = readFileSync(new URL("../components/CaseForm.tsx", import.meta.url), "utf8");
  const media = (query: string) => {
    const start = css.indexOf(`@media (${query})`);
    expect(start, query).toBeGreaterThan(-1);
    let depth = 0;
    for (let i = css.indexOf("{", start); i < css.length; i++) {
      if (css[i] === "{") depth++;
      if (css[i] === "}" && --depth === 0) return css.slice(start, i + 1);
    }
    return "";
  };

  it("narrow phones keep both buttons on one row, so the fixed bar stays short", () => {
    const narrow = media("max-width: 420px");
    expect(narrow).toMatch(/\.actions\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(narrow).toMatch(/\.actions :global\(\.pixel-btn\)\s*\{[^}]*min-width:\s*0/);
  });

  it("short screens (keyboard open) scroll the whole form, buttons included", () => {
    const short = media("max-height: 520px");
    expect(short).toMatch(/\.dialog\s*\{[^}]*overflow-y:\s*auto/);
    expect(short).toMatch(/\.scroll\s*\{[^}]*overflow:\s*visible/);
  });

  it("a focused field is scrolled fully into view, again after the keyboard resizes the screen", () => {
    expect(css).toMatch(/\.input\s*\{[^}]*scroll-margin-block:\s*12px/);
    expect(source).toContain('target.scrollIntoView({ block: "nearest", inline: "nearest" })');
    expect(source).toContain("revealField(e.currentTarget)");
    expect(source).toMatch(/visualViewport[\s\S]*addEventListener\("resize"/);
  });

  it("a focused judge reveals the whole card, not just its hidden 1px radio", () => {
    expect(source).toMatch(/el\.type === "radio" \? \(el\.closest\("label"\) \?\? el\) : el/);
    expect(source).toMatch(/name="judge"[\s\S]*onFocus=\{\(e\) => revealField\(e\.currentTarget\)\}/);
    expect(css).toMatch(/\.judgeCard\s*\{[^}]*scroll-margin-block:\s*10px/);
  });
});

describe("returning to the form after 'Edit the case'", () => {
  it("the form title can take focus without joining the Tab order, and labels the form", () => {
    const h1 = /<h1\b([^>]*)>([^<]*)<\/h1>/.exec(html);
    expect(h1?.[1]).toContain('tabindex="-1"');
    expect(h1?.[2].trim()).toBe("File a Case");
    const id = /id="([^"]+)"/.exec(h1?.[1] ?? "")?.[1];
    expect(html).toMatch(new RegExp(`<form\\b[^>]*aria-labelledby="${id}"`));
    // Programmatic focus on the title shows the same ring as the error heading, only for keyboard users.
    const css = readFileSync("components/CaseForm.module.css", "utf8");
    expect(css).toMatch(/\.title:focus\s*\{\s*outline:\s*none;\s*\}/);
    expect(css).toMatch(/\.title:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--plum\)/);
  });

  it("reads the focus request once, on mount, so later renders never move focus", () => {
    // Behaviour is checked in a real browser; this pins the one-shot shape the browser check relies on.
    const src = readFileSync("components/CaseForm.tsx", "utf8");
    expect(src).toContain("const focusTitle = useRef(focusTitleOnMount);");
    // The whole effect, exactly: one focus without scrolling, a reveal, and an empty dependency list.
    expect(src).toContain(
      "  useEffect(() => {\n    if (!focusTitle.current || !titleRef.current) return;\n    titleRef.current.focus({ preventScroll: true });\n    revealField(titleRef.current);\n  }, []);",
    );
    const court = readFileSync("components/Courtroom.tsx", "utf8");
    expect(court).toContain("focusTitleOnMount={editedFromError}");
    expect(court).toMatch(/if \(editedFromError && state\.phase === "FILING"\) setEditedFromError\(false\);/);
  });
});
