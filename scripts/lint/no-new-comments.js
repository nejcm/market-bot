import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const BASELINE_PATH = "scripts/lint/comment-baseline.json";
const BASELINE = JSON.parse(readFileSync(resolve(ROOT, BASELINE_PATH), "utf8"));
const DIRECTIVE =
  /^\s*(?:(?:oxlint|eslint)-(?:disable|enable)|@ts-|svelte-ignore\b|\/\s*<reference\b)/u;
const NOTE = /^[\s*]*(?:(?:why|shortcut):|https?:\/\/)/iu;
const MAX_NOTE_LINES = 2;

// Why: oxlint hands a Svelte file's script blocks to JS plugins, never its markup or styles.
function markupComments(filename) {
  if (!filename.endsWith(".svelte")) {
    return [];
  }
  const text = readFileSync(filename, "utf8");
  const styles = [...text.matchAll(/<style\b[\s\S]*?<\/style>/gu)]
    .map(([style]) => style)
    .join("\n");
  return [...text.matchAll(/<!--([\s\S]*?)-->/gu), ...styles.matchAll(/\/\*([\s\S]*?)\*\//gu)].map(
    ([, value]) => ({ type: "Block", value }),
  );
}

function countBannedCommentLines(comments) {
  let banned = 0;
  let noteLinesLeft = 0;
  let noteEnd = -1;
  for (const { type, value, loc } of comments) {
    if (type === "Shebang" || DIRECTIVE.test(value)) {
      continue;
    }
    const height = value.split("\n").length;
    if (NOTE.test(value)) {
      banned += Math.max(0, height - MAX_NOTE_LINES);
      noteLinesLeft = MAX_NOTE_LINES - height;
      noteEnd = loc?.end.line ?? -1;
    } else if (type === "Line" && noteLinesLeft > 0 && loc?.start.line === noteEnd + 1) {
      noteLinesLeft -= 1;
      noteEnd += 1;
    } else {
      banned += height;
    }
  }
  return banned;
}

const noNewComments = {
  meta: { type: "suggestion", schema: [] },
  create(context) {
    return {
      Program(node) {
        const { filename, sourceCode } = context;
        const file = relative(ROOT, filename).split(sep).join("/");
        const allowed = BASELINE[file] ?? 0;
        const count = countBannedCommentLines([
          ...sourceCode.getAllComments(),
          ...markupComments(filename),
        ]);
        if (count > allowed) {
          context.report({
            node,
            message: `${count} comment lines, ${allowed} allowed. Say it in code or an ADR; for a non-obvious why or trap use a "Why:" comment of at most ${MAX_NOTE_LINES} lines (docs/conventions.md).`,
          });
        } else if (count < allowed) {
          context.report({
            node,
            message: `${count} comment lines, fewer than the ${allowed} in the baseline. Set "${file}" to ${count} in ${BASELINE_PATH} (remove the entry at 0).`,
          });
        }
      },
    };
  },
};

const plugin = { meta: { name: "market-bot" }, rules: { "no-new-comments": noNewComments } };

export default plugin;
