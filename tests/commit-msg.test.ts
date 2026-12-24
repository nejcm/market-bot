import { describe, expect, test } from "bun:test";
import { commitMessageErrors } from "../scripts/commit-msg";

const TRAILER = "Co-authored-by: Someone <a@b.test>";

describe("commit message rules", () => {
  test.each([
    "feat(report): add a table",
    "refactor(scope)!: drop the old path",
    'chore(deps): bump `Vite` and "Svelte"',
    "chore: 3 Things",
    "fix: wait for it...",
    `chore: ${"a".repeat(65)}`,
    `docs: a\n\n${"b".repeat(100)}`,
    `docs: a\n\nhttps://example.test/${"b".repeat(100)}`,
    `docs: a\n\n${TRAILER}\n\nThe trailer above is not in the last paragraph.`,
    `docs: a\n\n# ${TRAILER}\n`,
    `docs: a\n\n# ------------------------ >8 ------------------------\n${"+".repeat(200)}\n${TRAILER}`,
    "Merge branch 'master' into feature",
    'Revert "feat: Something"',
    "fixup! Anything",
    "# only comments\n",
  ])("accepts %j", (message) => {
    expect(commitMessageErrors(message)).toEqual([]);
  });

  test.each([
    ["add a table", "type(scope): subject"],
    ["chore:missing space", "type(scope): subject"],
    ["build: a", "type must be"],
    ["Fix: a", "type must be"],
    ["chore: Add a table", "lower-case"],
    ["chore: bump Vite", "lower-case"],
    ["chore: a.", "full stop"],
    ["chore: a ", "whitespace"],
    [`chore: ${"a".repeat(66)}`, "72 characters"],
    ["docs: a\nbody", "blank line"],
    [`docs: a\n\n${"b".repeat(101)}`, "100 characters"],
    [`docs: a\n\nbody\n\n${TRAILER}\n`, "Co-authored-by"],
    [`docs: a\r\n\r\n${TRAILER.toLowerCase()}\r\n`, "Co-authored-by"],
  ])("rejects %j", (message, error) => {
    expect(commitMessageErrors(message)).toEqual([expect.stringContaining(error)]);
  });
});
