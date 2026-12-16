import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  PLATFORMS,
  SHARE_DOMAIN,
  composeUrl,
  sharePlan,
  shareMessage,
  shareStatus,
  type Platform,
} from "@/lib/socialShare";
import { SharePanel } from "@/components/SharePanel";

const HEADLINE = "Court Sides With Theo; Mira Ordered to Reflect";
const MESSAGE = shareMessage(HEADLINE);
const panel = (canShareImage: boolean) =>
  renderToStaticMarkup(
    createElement(SharePanel, {
      id: "share",
      message: MESSAGE,
      getPng: async () => new Blob(),
      filename: "tiny-court-ruling-tc-1.png",
      canShareImage,
      onShareImage: () => {},
      busy: false,
    }),
  );
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");

describe("share message", () => {
  it("names the ruling's headline and invites people to the site", () => {
    expect(SHARE_DOMAIN).toBe("tinycourt.com");
    expect(MESSAGE).toBe(`⚖️ The Tiny Court has ruled: “${HEADLINE}” — settle your own petty dispute at tinycourt.com`);
  });

  it("still reads well without a headline", () => {
    expect(shareMessage("  ")).toBe("⚖️ The Tiny Court has ruled — settle your own petty dispute at tinycourt.com");
  });

  it("fits in an X post with room to spare at the longest headline", () => {
    expect(shareMessage("x".repeat(60)).length).toBeLessThan(200);
  });
});

describe("where each platform button goes", () => {
  it("fills in the message only on X, whose post page accepts text", () => {
    const x = new URL(composeUrl("x", MESSAGE));
    expect(`${x.origin}${x.pathname}`).toBe("https://x.com/intent/post");
    expect([...x.searchParams.keys()]).toEqual(["text"]);
    expect(x.searchParams.get("text")).toBe(MESSAGE);
  });

  it("opens LinkedIn, Facebook and Instagram on their own pages with no case content in the URL", () => {
    expect(composeUrl("linkedin", MESSAGE)).toBe("https://www.linkedin.com/feed/");
    expect(composeUrl("facebook", MESSAGE)).toBe("https://www.facebook.com/");
    expect(composeUrl("instagram", MESSAGE)).toBe("https://www.instagram.com/");
  });

  it("puts the image on the clipboard for X, and the message on it elsewhere with the image saved", () => {
    expect(sharePlan("x", true)).toEqual({ copy: "image", save: false });
    expect(sharePlan("x", false)).toEqual({ copy: null, save: true });
    for (const p of ["linkedin", "facebook", "instagram"] as Platform[]) {
      expect(sharePlan(p, true)).toEqual({ copy: "message", save: true });
      expect(sharePlan(p, false)).toEqual({ copy: "message", save: true });
    }
  });
});

describe("status after a platform button", () => {
  it("tells the user the one step left", () => {
    expect(shareStatus("x", { copied: "image", saved: false, opened: true })).toBe(
      "Ruling image copied. Paste it (Ctrl+V or ⌘V) into the post in the X tab that opened, then post.",
    );
    expect(shareStatus("x", { copied: null, saved: true, opened: true })).toBe(
      "Ruling image saved. Attach it to the post in the X tab that opened, then post.",
    );
    expect(shareStatus("linkedin", { copied: "message", saved: true, opened: true })).toBe(
      "Message copied and ruling image saved. In the LinkedIn tab that opened, start a post, add the saved ruling image and paste the message.",
    );
    expect(shareStatus("instagram", { copied: "message", saved: true, opened: true })).toBe(
      "Message copied and ruling image saved. In the Instagram tab that opened, choose Create, pick the saved ruling image and paste the message as the caption.",
    );
  });

  it("says when the message could not be copied, and when the tab was blocked", () => {
    expect(shareStatus("facebook", { copied: null, saved: true, opened: true })).toBe(
      "Ruling image saved. In the Facebook tab that opened, start a post, add the saved ruling image, then copy the message above and paste it in.",
    );
    expect(shareStatus("x", { copied: "image", saved: false, opened: false })).toBe(
      "Ruling image copied. Paste it (Ctrl+V or ⌘V) into the post in X, then post. Your browser blocked the new tab; use the link below.",
    );
  });
});

describe("share panel", () => {
  it("shows the exact message before anything is shared, and says it names both people", () => {
    const t = text(panel(true));
    expect(t).toContain("Your post will say:");
    expect(t).toContain(MESSAGE);
    expect(t).toContain("including both names");
    expect(t).toContain("Copy message");
  });

  it("offers a button for each of X, LinkedIn, Facebook and Instagram, each saying it opens a new tab", () => {
    const html = panel(false);
    for (const { label } of PLATFORMS) {
      expect(html).toMatch(new RegExp(`<button[^>]*>${label}<span class="sr-only"> \\(opens in a new tab\\)</span></button>`));
    }
    expect(PLATFORMS.map((p) => p.id)).toEqual(["x", "linkedin", "facebook", "instagram"]);
  });

  it("is honest that only X can be filled in from a website", () => {
    expect(text(panel(false))).toContain(
      "LinkedIn, Facebook and Instagram can't be filled in by a website, so the message is copied and the image saved for you to add.",
    );
  });

  it("offers the share menu with image and message only where the device can share files", () => {
    expect(text(panel(true))).toContain("Share image and message");
    expect(text(panel(true))).toContain("Some apps keep only the image");
    expect(text(panel(false))).not.toContain("Share image and message");
  });

  it("contains no links, so nothing leaves the page until a button is clicked", () => {
    expect(panel(true)).not.toContain("<a ");
    expect(panel(true)).not.toContain("href=");
  });

  it("sends the message, not just the headline, through the share menu, and renders the image once", () => {
    const src = readFileSync("components/VerdictLayer.tsx", "utf8");
    expect(src).toContain("text: message,");
    expect(src).toContain("const message = shareMessage(verdict.headline);");
    expect(src).toMatch(/if \(shareOpen\) rulingPng\(\)/);
    expect(src).toContain("aria-expanded={shareOpen}");
    expect(src).not.toMatch(/\{shareable && \(\s*<button/);
  });
});
