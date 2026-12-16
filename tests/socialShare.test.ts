import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LINK_TARGETS, SHARE_TEXT, SHARE_URL, shareLinkUrl, xPostText } from "@/lib/socialShare";
import { SharePanel } from "@/components/SharePanel";

const HEADLINE = "Mira's Last Dumpling Was Fair Game";
const panel = (canShareImage: boolean) =>
  renderToStaticMarkup(
    createElement(SharePanel, { id: "share", headline: HEADLINE, canShareImage, onShareImage: () => {}, busy: false }),
  );
const anchors = (html: string) => [...html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0]);
const hrefs = (html: string) => anchors(html).map((a) => a.match(/href="([^"]*)"/)![1].replace(/&amp;/g, "&"));

describe("social share links", () => {
  it("use each site's own https share page and link to the site itself", () => {
    expect(SHARE_URL).toBe("https://tinycourt.com");
    const enc = encodeURIComponent(SHARE_URL);
    expect(shareLinkUrl("x")).toBe(`https://x.com/intent/post?text=${encodeURIComponent(SHARE_TEXT)}&url=${enc}`);
    expect(shareLinkUrl("linkedin")).toBe(`https://www.linkedin.com/sharing/share-offsite/?url=${enc}`);
    expect(shareLinkUrl("facebook")).toBe(`https://www.facebook.com/sharer/sharer.php?u=${enc}`);
  });

  it("send no case content by default", () => {
    for (const { id } of LINK_TARGETS) {
      const u = new URL(shareLinkUrl(id));
      const all = [...u.searchParams.values()].join(" ");
      expect(all).not.toContain("Dumpling");
      expect([...u.searchParams.values()]).toContain(SHARE_URL);
    }
    expect(xPostText(null)).toBe(SHARE_TEXT);
    expect(xPostText("   ")).toBe(SHARE_TEXT);
  });

  it("add the headline to the X post only when asked, and never to LinkedIn or Facebook", () => {
    const x = new URL(shareLinkUrl("x", { headline: HEADLINE }));
    expect(x.searchParams.get("text")).toBe(`“${HEADLINE}” — my ruling from Tiny Courtroom.`);
    expect(x.searchParams.get("url")).toBe(SHARE_URL);
    for (const id of ["linkedin", "facebook"] as const) {
      expect(shareLinkUrl(id, { headline: HEADLINE })).toBe(shareLinkUrl(id));
    }
  });

  it("encode characters that would otherwise break or extend the URL", () => {
    const x = new URL(shareLinkUrl("x", { headline: "A & B #win ?q=1" }));
    expect(x.searchParams.get("text")).toBe("“A & B #win ?q=1” — my ruling from Tiny Courtroom.");
    expect([...x.searchParams.keys()]).toEqual(["text", "url"]);
  });
});

describe("share panel", () => {
  it("offers X, LinkedIn and Facebook as plain links that open a new tab without referrer or opener", () => {
    const html = panel(true);
    const links = anchors(html);
    expect(links).toHaveLength(3);
    expect(hrefs(html)).toEqual(LINK_TARGETS.map((t) => shareLinkUrl(t.id)));
    for (const a of links) {
      expect(a).toContain('target="_blank"');
      expect(a).toMatch(/rel="[^"]*\bnoopener\b[^"]*"/);
      expect(a).toMatch(/rel="[^"]*\bnoreferrer\b[^"]*"/);
      expect(a).toContain("(opens in a new tab)");
    }
  });

  it("starts with the headline opt-in unticked and no case content in any link", () => {
    const html = panel(true);
    expect(html).toMatch(/<input[^>]*type="checkbox"(?![^>]*checked)[^>]*>/);
    for (const h of hrefs(html)) expect(h).not.toContain("Dumpling");
    expect(html).toContain("Add the ruling&#x27;s headline to the X post (it may name you both)");
  });

  it("offers the image share only where the device can share files, and says what the image contains", () => {
    expect(panel(true)).toContain("Share the ruling image");
    expect(panel(true)).toContain("including both names and");
    expect(panel(false)).not.toContain("Share the ruling image");
  });

  it("is honest that Instagram cannot be posted to from a website", () => {
    expect(panel(true)).toContain("has no way to post from a website");
    expect(panel(true)).toContain("pick Instagram if your device lists it");
    const noFiles = panel(false);
    expect(noFiles).toContain("Save the ruling, then post the image from the Instagram app.");
    expect(noFiles).not.toContain("pick Instagram");
    expect(noFiles).not.toMatch(/instagram\.com/i);
  });

  it("is opened from a Share toggle that is always shown, not only on devices that can share files", () => {
    const src = readFileSync("components/VerdictLayer.tsx", "utf8");
    expect(src).toContain("aria-expanded={shareOpen}");
    expect(src).toContain("aria-controls={sharePanelId}");
    expect(src).not.toMatch(/\{shareable && \(\s*<button/);
  });
});
