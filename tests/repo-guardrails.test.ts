import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, normalize } from "node:path";
import { RUN_TYPE_REGISTRY } from "../src/domain/run-types";
import { EQUITY_RUN_FIXTURES } from "../src/replay/fixture-run";

const ROOT = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

// Plain git pathspecs: `*` also matches `/`.
function tracked(...patterns: string[]): string[] {
  const out = Bun.spawnSync(["git", "ls-files", "--", ...patterns], { cwd: ROOT });
  if (out.exitCode !== 0) {
    throw new Error(`git ls-files failed: ${out.stderr.toString()}`);
  }
  return out.stdout.toString().split("\n").filter(Boolean);
}

const tokens = (text: string, pattern: RegExp) =>
  new Set([...text.matchAll(pattern)].map((match) => match[1] ?? ""));

const sourceFiles = tracked("src/*.ts", "app/*.ts", "app/*.svelte", "scripts/*.ts");
const docFiles = tracked("*.md");

describe("env vars", () => {
  const readNames = sourceFiles.flatMap((file) => [
    ...tokens(read(file), /\benv(?:\.|\[["'])(MARKET_BOT_[A-Z0-9_]+)/gu),
  ]);
  const declared = tokens(read(".env.example"), /^#?\s*(MARKET_BOT_[A-Z0-9_]+)=/gmu);
  const documented = tokens(read("docs/configuration.md"), /\b(MARKET_BOT_[A-Z0-9_]+)/gu);

  test("every MARKET_BOT_* var read via env is declared in .env.example and docs/configuration.md", () => {
    expect(readNames.length).toBeGreaterThan(0);
    expect(readNames.filter((name) => !declared.has(name))).toEqual([]);
    expect(readNames.filter((name) => !documented.has(name))).toEqual([]);
  });
});

test("every research run type is documented in docs/run-types.md", () => {
  const documented = tokens(read("docs/run-types.md"), /`([a-z-]+)`/gu);
  expect(Object.keys(RUN_TYPE_REGISTRY).filter((type) => !documented.has(type))).toEqual([]);
});

test("tests get a temp root that is removed after the file", () => {
  expect(tmpdir()).toContain("market-bot-tests-");
});

test("every run fixture directory is replayed by bun run check", () => {
  const dirs = readdirSync(join(ROOT, "tests/fixtures/runs"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const listed: readonly string[] = EQUITY_RUN_FIXTURES;
  expect(dirs.filter((dir) => !listed.includes(dir))).toEqual([]);
});

const stripCode = (markdown: string) =>
  markdown.replaceAll(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gmu, "").replaceAll(/`[^`\n]*`/gu, "");

function anchors(markdown: string): Set<string> {
  const seen = new Map<string, number>();
  const out = new Set(tokens(markdown, /\b(?:id|name)="([^"]+)"/gu));
  for (const [, heading = ""] of stripCode(markdown).matchAll(/^#{1,6}\s+(.+?)\s*#*$/gmu)) {
    const slug = heading
      .replaceAll(/\[([^\]]*)\]\([^)]*\)/gu, "$1")
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}\s_-]/gu, "")
      .replaceAll(/\s/gu, "-");
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    out.add(count === 0 ? slug : `${slug}-${String(count)}`);
  }
  return out;
}

function localLinks(markdown: string): string[] {
  const body = stripCode(markdown);
  return [
    ...tokens(body, /\]\(\s*<?([^)\s>]+)>?(?:\s+["'(][^)]*)?\)/gu),
    ...tokens(body, /^\s{0,3}\[[^\]]+\]:\s*<?([^\s>]+)/gmu),
  ].filter((target) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/iu.test(target));
}

describe("doc references", () => {
  test.each(docFiles)("%s local links and fragments resolve", (file) => {
    const broken: string[] = [];
    for (const target of localLinks(read(file))) {
      const [rawPath = "", fragment] = target.split("#");
      const path = rawPath === "" ? file : normalize(join(dirname(file), decodeURI(rawPath)));
      if (!existsSync(join(ROOT, path))) {
        broken.push(target);
      } else if (
        fragment !== undefined &&
        path.endsWith(".md") &&
        !anchors(read(path)).has(fragment)
      ) {
        broken.push(target);
      }
    }
    expect(broken).toEqual([]);
  });

  test("every ADR is in the ADR index", () => {
    const index = read("docs/adr/README.md");
    const adrs = readdirSync(join(ROOT, "docs/adr")).filter((name) => /^\d{4}-.+\.md$/u.test(name));
    expect(adrs.length).toBeGreaterThan(0);
    expect(adrs.filter((adr) => !index.includes(`(./${adr})`))).toEqual([]);
  });
});

test("toolchain stays Bun + oxc", () => {
  const pkg = JSON.parse(read("package.json")) as Record<
    string,
    Record<string, string> | undefined
  >;
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  expect(
    deps.filter((dep) => /^(?:eslint|prettier|@biomejs\/|zod$|ts-node$|jest$|vitest$)/u.test(dep)),
  ).toEqual([]);
  expect(
    tracked(".eslintrc*", "eslint.config.*", ".prettierrc*", "prettier.config.*", "biome.json*"),
  ).toEqual([]);
});

test("working notes are never committed", () => {
  expect(tracked(".plans", ".reviews")).toEqual([]);
});
