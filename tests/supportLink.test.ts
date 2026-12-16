import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SUPPORT_URL, SupportLink } from "@/components/SupportLink";
import { TitleScreen, type Screen } from "@/components/TitleScreen";

const title = (screen: Screen) =>
  renderToStaticMarkup(
    createElement(TitleScreen, {
      screen,
      themeId: "spring",
      onTheme: () => {},
      onStart: () => {},
      onHowTo: () => {},
      onBack: () => {},
    }),
  );
const anchors = (html: string) => [...html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0]);
const visibleText = (html: string) =>
  html
    .replace(/<span[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/span>/g, "")
    .replace(/<[^>]+>/g, "")
    .trim();

describe("Buy Me a Coffee link", () => {
  const link = renderToStaticMarkup(createElement(SupportLink));

  it("points at the right page over https", () => {
    expect(SUPPORT_URL).toBe("https://buymeacoffee.com/esalce");
    expect(link).toContain(`href="${SUPPORT_URL}"`);
  });

  it("opens in a new tab without giving the page access to the app", () => {
    expect(link).toContain('target="_blank"');
    expect(link).toMatch(/rel="[^"]*\bnoopener\b[^"]*"/);
    expect(link).toMatch(/rel="[^"]*\bnoreferrer\b[^"]*"/);
  });

  it("has a readable name that says it opens a new tab, with the emoji hidden from screen readers", () => {
    expect(visibleText(link)).toBe("Buy me a coffee (opens in a new tab)");
    expect(link).toMatch(/<span aria-hidden="true">☕ <\/span>/);
    expect(link).toContain('<span class="sr-only"> (opens in a new tab)</span>');
  });

  it("is on the title screen once, as the only link", () => {
    const links = anchors(title("title"));
    expect(links).toHaveLength(1);
    expect(links[0]).toContain(`href="${SUPPORT_URL}"`);
  });

  it("is not on the how-to screen", () => {
    expect(title("howto")).not.toContain(SUPPORT_URL);
  });

  it("is a large enough tap target and has a visible focus ring", () => {
    const css = readFileSync(new URL("../components/SupportLink.module.css", import.meta.url), "utf8");
    const minHeight = Number(css.match(/\.link\s*\{[^}]*min-height:\s*(\d+)px/)?.[1]);
    expect(minHeight).toBeGreaterThanOrEqual(44);
    expect(css).toMatch(/\.link:focus-visible\s*\{[^}]*outline:\s*3px solid/);
  });

  it("loads no third-party script or widget", () => {
    expect(link).not.toMatch(/<script|<iframe|<img/);
  });
});
