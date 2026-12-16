import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// next/font only works inside the Next compiler; the layout just needs a variable name from each.
vi.mock("next/font/google", () => {
  const font = () => ({ variable: "font", className: "font" });
  return { Old_Standard_TT: font, Pixelify_Sans: font, Press_Start_2P: font, UnifrakturCook: font };
});
import { metadata } from "@/app/layout";
import { OG_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

const imagePath = path.join(process.cwd(), "public", OG_IMAGE.url);

function pngInfo(buf: Buffer) {
  const signature = buf.subarray(0, 8).toString("hex");
  // IHDR is the first chunk: width and height are big-endian uint32 at bytes 16 and 20.
  return {
    signature,
    chunk: buf.subarray(12, 16).toString("ascii"),
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe("link preview metadata", () => {
  it("resolves relative URLs against the public https site", () => {
    expect(String(metadata.metadataBase)).toBe(`${SITE_URL}/`);
    expect(new URL(OG_IMAGE.url, metadata.metadataBase!).href).toBe("https://tinycourt.com/og-image.png");
    expect(SITE_URL).toMatch(/^https:\/\/[^/]+$/);
  });

  it("gives Open Graph the fields LinkedIn reads", () => {
    const og = metadata.openGraph as Record<string, unknown>;
    expect(og).toMatchObject({
      type: "website",
      url: "/",
      siteName: SITE_NAME,
      title: SITE_NAME,
      description: SITE_DESCRIPTION,
    });
    expect(og.images).toEqual([OG_IMAGE]);
    expect(metadata.title).toBe(SITE_NAME);
    expect(metadata.description).toBe(SITE_DESCRIPTION);
  });

  it("asks X/Twitter for a large image card with the same picture", () => {
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image", images: [OG_IMAGE] });
  });

  it("describes the image in words and keeps the copy preview-sized", () => {
    expect(OG_IMAGE.alt).toMatch(/courtroom/i);
    expect(OG_IMAGE.alt.length).toBeLessThanOrEqual(200);
    expect(SITE_DESCRIPTION.length).toBeLessThanOrEqual(160);
  });
});

describe("public/og-image.png", () => {
  it("exists as a 1200×630 PNG matching the declared size", () => {
    const info = pngInfo(readFileSync(imagePath));
    expect(info.signature).toBe("89504e470d0a1a0a");
    expect(info.chunk).toBe("IHDR");
    expect([info.width, info.height]).toEqual([OG_IMAGE.width, OG_IMAGE.height]);
    expect(OG_IMAGE.width / OG_IMAGE.height).toBeCloseTo(1.91, 1);
    expect(OG_IMAGE.type).toBe("image/png");
  });

  it("is small enough for LinkedIn and other scrapers", () => {
    const bytes = statSync(imagePath).size;
    expect(bytes).toBeGreaterThan(10_000);
    expect(bytes).toBeLessThan(1_000_000);
  });
});
