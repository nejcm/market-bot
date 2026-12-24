import { readFileSync } from "node:fs";

const TYPES = ["feat", "fix", "refactor", "docs", "test", "chore", "perf", "ci"];
const HEADER_MAX = 72;
const BODY_LINE_MAX = 100;
const HEADER = /^(\w+)(?:\(.*\))?!?: (.+)$/u;
const GENERATED =
  /^(?:Merge (?:pull request|branch|tag|remote-tracking branch) |Merge .* into |[Rr]e(?:vert|apply) |(?:amend|fixup|squash)!)/u;
// `commit.verbose` appends the diff below this line.
const SCISSORS = /^. -{24} >8 -{24}$/mu;

function subjectIsLowerCase(subject: string): boolean {
  if (!/^[\p{Ll}\p{Lu}\p{Lt}]/u.test(subject)) {
    return true;
  }
  const unquoted = subject.replaceAll(/`.*?`|".*?"|'.*?'/gu, "");
  return unquoted === unquoted.toLowerCase();
}

export function commitMessageErrors(raw: string): readonly string[] {
  const [message = ""] = raw.replaceAll("\r\n", "\n").split(SCISSORS);
  const text = message.replaceAll(/^#.*\n?/gmu, "").replaceAll(/^\n+|\n+$/gu, "");
  const [header = "", ...body] = text.split("\n");
  // Git itself aborts on an empty message.
  if (text === "" || GENERATED.test(header)) {
    return [];
  }
  const [, type = "", subject = ""] = HEADER.exec(header) ?? [];
  // Git reads trailers only from the last paragraph, so a co-author line earlier in the body is not one.
  const trailers =
    text
      .trim()
      .split(/\n\s*\n/u)
      .at(-1) ?? "";
  const checks: readonly (readonly [boolean, string])[] = [
    [subject !== "", "header must look like `type(scope): subject`"],
    [subject === "" || TYPES.includes(type), `type must be one of ${TYPES.join(", ")}`],
    [subjectIsLowerCase(subject), "subject must be lower-case (quoted text may keep its case)"],
    [!header.endsWith(".") || header.endsWith("..."), "header must not end with a full stop"],
    [header === header.trim(), "header must not start or end with whitespace"],
    [
      header.length <= HEADER_MAX,
      `header must not exceed ${String(HEADER_MAX)} characters, it has ${String(header.length)}`,
    ],
    // Git folds lines up to the first blank one into the subject, and release.ts puts that in the changelog.
    [(body[0] ?? "").trim() === "", "a blank line must follow the header"],
    [
      body.every((line) => line.length <= BODY_LINE_MAX || /\bhttps?:\/\/\S/u.test(line)),
      `body lines must not exceed ${String(BODY_LINE_MAX)} characters, except lines with a URL`,
    ],
    [!/^co-authored-by:/imu.test(trailers), "drop the Co-authored-by trailer"],
  ];
  return checks.flatMap(([passes, error]) => (passes ? [] : [error]));
}

if (import.meta.main) {
  const errors = commitMessageErrors(readFileSync(process.argv.at(-1) ?? "", "utf8"));
  if (errors.length > 0) {
    process.stderr.write(`${errors.map((error) => `commit message: ${error}`).join("\n")}\n`);
    process.exitCode = 1;
  }
}
