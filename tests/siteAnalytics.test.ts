import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { BeforeSendEvent } from "@vercel/analytics/next";
import { redactAnalyticsUrl } from "@/components/SiteAnalytics";

const view = (url: string): BeforeSendEvent => ({ type: "pageview", url });

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}
const SOURCES = ["app", "components", "lib"].flatMap(sourceFiles);

describe("analytics URL redaction", () => {
  it("drops the query string and fragment, keeping the origin and path", () => {
    expect(redactAnalyticsUrl(view("https://tinycourt.com/?dispute=dumpling&name=Mira#verdict")).url).toBe(
      "https://tinycourt.com/",
    );
    expect(redactAnalyticsUrl(view("https://tinycourt.com/some/path?x=1")).url).toBe("https://tinycourt.com/some/path");
    expect(redactAnalyticsUrl(view("https://tinycourt.com/#only-a-hash")).url).toBe("https://tinycourt.com/");
  });

  it("leaves an already clean URL and the other event fields unchanged", () => {
    const e = { type: "pageview", url: "https://tinycourt.com/", route: "/" } as BeforeSendEvent;
    expect(redactAnalyticsUrl(e)).toEqual(e);
    expect(redactAnalyticsUrl(e)).not.toBe(e);
  });

  it("drops the search and hash even when they carry encoded or odd characters", () => {
    const out = redactAnalyticsUrl(view("https://tinycourt.com/?q=%E2%80%9CMira%E2%80%9D&&#a?b#c")).url;
    expect(out).toBe("https://tinycourt.com/");
  });
});

describe("analytics wiring", () => {
  it("is rendered once, from the root layout", () => {
    const layout = readFileSync("app/layout.tsx", "utf8");
    expect(layout).toContain('import SiteAnalytics from "@/components/SiteAnalytics";');
    expect(layout.match(/<SiteAnalytics \/>/g)).toHaveLength(1);
  });

  it("passes the redaction to Vercel's Analytics component and nothing else", () => {
    const src = readFileSync("components/SiteAnalytics.tsx", "utf8");
    expect(src).toContain('from "@vercel/analytics/next"');
    expect(src).toContain("<Analytics beforeSend={redactAnalyticsUrl} />");
  });

  it("is imported only by the analytics wrapper, and no custom events are sent anywhere", () => {
    const users = SOURCES.filter((f) => readFileSync(f, "utf8").includes("@vercel/analytics"));
    expect(users).toEqual([join("components", "SiteAnalytics.tsx")]);
    for (const f of SOURCES) {
      const s = readFileSync(f, "utf8");
      expect(s, f).not.toMatch(/\btrack\s*\(/);
      expect(s, f).not.toMatch(/\bva\s*\(\s*["']event["']/);
    }
  });
});
