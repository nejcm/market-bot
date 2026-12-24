import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import commentBaseline from "../scripts/lint/comment-baseline.json";

const ROOT = resolve(import.meta.dir, "..");
const dir = mkdtempSync(join(tmpdir(), "no-new-comments-"));

afterAll(() => rmSync(dir, { recursive: true, force: true }));

function lint(name: string, source: string): string {
  const file = join(dir, name);
  writeFileSync(file, source);
  const { stdout } = Bun.spawnSync(
    ["bun", "x", "oxlint", "-c", join(ROOT, ".oxlintrc.json"), "--quiet", file],
    { cwd: ROOT },
  );
  return stdout.toString();
}

describe("no-new-comments lint rule", () => {
  test.each([
    ["line.ts", "// Adds one.\nexport const a = 1;\n", 1],
    ["trailing.ts", "export const a = 1; // One\n", 1],
    ["block.ts", "/**\n * Adds one.\n */\nexport const a = 1;\n", 3],
    ["long-why.ts", "// Why: one\n// Two\n// Three\nexport const a = 1;\n", 1],
    ["detached.ts", "// Why: one\n\n// Two\nexport const a = 1;\n", 1],
    ["markup.svelte", "<script>\n  let a = 1;\n</script>\n\n<!-- The value -->\n{a}\n", 1],
  ])("rejects the comment in %s", (name, source, lines) => {
    expect(lint(name, source)).toContain(`${lines} comment lines, 0 allowed`);
  });

  test("accepts directives, short Why and Shortcut notes, and links", () => {
    const source = [
      "#!/usr/bin/env bun",
      "// Why: the provider sends seconds,",
      "// Not milliseconds.",
      "// Shortcut: one page only, add paging past 100 rows.",
      "// https://example.com/spec",
      "// @ts-expect-error the value is wrong on purpose",
      "// oxlint-disable-next-line no-console",
      'export const a: number = "1";',
      "",
    ].join("\n");
    expect(lint("allowed.ts", source)).not.toContain("no-new-comments");
  });

  test("keeps baseline entries only for files that exist", async () => {
    const files = Object.keys(commentBaseline);
    const found = await Promise.all(files.map((file) => Bun.file(join(ROOT, file)).exists()));
    expect(files.filter((_, index) => found[index] !== true)).toEqual([]);
  });
});
