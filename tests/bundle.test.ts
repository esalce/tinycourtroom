import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The API key must never reach the client bundle. Walk every client-side
 * source file (components/, animations/, app/ except app/api) and everything
 * it imports from the repo, and check nothing pulls in the SDK, the verdict
 * service, or the key.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CLIENT_DIRS = ["components", "animations", "app"];
const EXCLUDE = [join(ROOT, "app", "api")];
const EXTS = [".ts", ".tsx", ".js", ".jsx", ".mjs"];

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (EXCLUDE.some((x) => p === x || p.startsWith(x + "/"))) return [];
    if (statSync(p).isDirectory()) return walk(p);
    return EXTS.some((e) => p.endsWith(e)) ? [p] : [];
  });
}

const IMPORT_RE = /(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']|require\(\s*["']([^"']+)["']\s*\)/g;

function specifiers(src: string): string[] {
  return [...src.matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]);
}

function resolveLocal(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(ROOT, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  for (const c of [base, ...EXTS.map((e) => base + e), ...EXTS.map((e) => join(base, "index" + e))]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

const entries = CLIENT_DIRS.flatMap((d) => walk(join(ROOT, d)));

/** Map each reachable file to the client entry that first reached it. */
const reachable = new Map<string, string>();
for (const entry of entries) {
  const stack = [entry];
  while (stack.length) {
    const f = stack.pop()!;
    if (reachable.has(f)) continue;
    reachable.set(f, entry);
    for (const spec of specifiers(readFileSync(f, "utf8"))) {
      const r = resolveLocal(f, spec);
      if (r && EXTS.some((e) => r.endsWith(e))) stack.push(r);
    }
  }
}

const rel = (p: string) => relative(ROOT, p);

describe("client bundle stays free of server secrets", () => {
  it("finds client source files to scan", () => {
    expect(entries.length).toBeGreaterThan(5);
    expect(entries.some((f) => rel(f) === "app/page.tsx")).toBe(true);
    expect(entries.some((f) => rel(f).startsWith("app/api"))).toBe(false);
  });

  it.each([...reachable.keys()].map((f) => [rel(f), f]))("%s", (_name, file) => {
    const src = readFileSync(file, "utf8");
    const via = rel(reachable.get(file)!);
    const specs = specifiers(src);
    expect(specs.filter((s) => s.startsWith("@anthropic-ai/sdk")), `reached from ${via}`).toEqual([]);
    expect(specs.filter((s) => /(^|\/)lib\/verdictService$|^\.\/verdictService$/.test(s)), `reached from ${via}`).toEqual([]);
    expect(src.includes("ANTHROPIC_API_KEY"), `reached from ${via}`).toBe(false);
    expect(rel(file)).not.toBe("lib/verdictService.ts");
    expect(rel(file)).not.toBe("lib/verdictHandler.ts");
  });
});
