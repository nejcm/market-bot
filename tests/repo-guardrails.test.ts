import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { RUN_TYPE_REGISTRY } from "../src/domain/run-types";
import { EQUITY_RUN_FIXTURES } from "../src/replay/fixture-run";

const ROOT = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

// Plain git pathspecs: `*` also matches `/`.
function tracked(...patterns: string[]): string[] {
  const out = Bun.spawnSync(["git", "ls-files", "--", ...patterns], { cwd: ROOT });
  return out.stdout.toString().split("\n").filter(Boolean);
}

const sourceFiles = tracked("src/*.ts", "app/*.ts", "app/*.svelte", "scripts/*.ts");
const docFiles = tracked("*.md");

describe("env vars", () => {
  const names = new Set(
    sourceFiles.flatMap((file) => read(file).match(/\bMARKET_BOT_[A-Z0-9_]*[A-Z0-9]\b/gu) ?? []),
  );
  const envExample = read(".env.example");
  const configDoc = read("docs/configuration.md");

  test("every MARKET_BOT_* var read in code is in .env.example and docs/configuration.md", () => {
    expect(names.size).toBeGreaterThan(0);
    expect([...names].filter((name) => !envExample.includes(name))).toEqual([]);
    expect([...names].filter((name) => !configDoc.includes(name))).toEqual([]);
  });
});

test("every research run type is documented in docs/run-types.md", () => {
  const doc = read("docs/run-types.md");
  expect(Object.keys(RUN_TYPE_REGISTRY).filter((type) => !doc.includes(type))).toEqual([]);
});

test("every run fixture directory is replayed by bun run check", () => {
  const dirs = readdirSync(join(ROOT, "tests/fixtures/runs"));
  const listed: readonly string[] = EQUITY_RUN_FIXTURES;
  expect(dirs.filter((dir) => !listed.includes(dir))).toEqual([]);
});

describe("doc references", () => {
  const adrIndex = read("docs/adr/README.md");

  test.each(docFiles)("%s links and path citations resolve", (file) => {
    const body = read(file);
    const broken: string[] = [];
    for (const [, target = ""] of body.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/gu)) {
      if (/^[a-z]+:/u.test(target)) {
        continue;
      }
      const path = normalize(join(dirname(file), target));
      if (!existsSync(join(ROOT, path))) {
        broken.push(target);
      }
      const adr = /^docs\/adr\/(\d{4}-[\w-]+\.md)$/u.exec(path)?.[1];
      if (adr !== undefined && !adrIndex.includes(`./${adr}`)) {
        broken.push(`${target} (not in docs/adr/README.md)`);
      }
    }
    for (const [, path = ""] of body.matchAll(
      /`((?:src|tests|scripts|app|docs|prompts)\/[\w./-]+\.(?:ts|md|json|svelte))`/gu,
    )) {
      if (!existsSync(join(ROOT, path))) {
        broken.push(path);
      }
    }
    expect(broken).toEqual([]);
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
