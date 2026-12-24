import { expect, test } from "bun:test";
import { misrunTestFiles } from "../scripts/test-shards";

function junit(...files: readonly string[]): string {
  return files
    .map(
      (file) =>
        `  <testsuite name="${file}" file="${file}">\n    <testsuite name="x" file="${file}">\n`,
    )
    .join("");
}

test("names files that no shard or more than one shard ran", () => {
  const expected = ["tests/a.test.ts", "tests/b.test.ts", "tests/c.test.ts"];

  expect(
    misrunTestFiles(expected, [junit("tests/a.test.ts"), junit(...expected.slice(1))]),
  ).toEqual([]);
  expect(
    misrunTestFiles(expected, [junit(...expected.slice(0, 2)), junit("tests/a.test.ts")]),
  ).toEqual([
    "tests/a.test.ts ran in 2 shards, expected 1",
    "tests/c.test.ts ran in 0 shards, expected 1",
  ]);
});
