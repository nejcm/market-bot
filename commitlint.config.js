// Git reads trailers only from the last paragraph, so a co-author line earlier in the body is not one.
const trailerBlock = (raw) =>
  raw
    .replaceAll(/^#.*$/gmu, "")
    .trim()
    .split(/\n\s*\n/u)
    .at(-1) ?? "";

const config = {
  extends: ["@commitlint/config-conventional"],
  plugins: [
    {
      rules: {
        "no-co-authored-by": ({ raw }) => [
          !/^co-authored-by:/imu.test(trailerBlock(raw ?? "")),
          "drop the Co-authored-by trailer",
        ],
      },
    },
  ],
  rules: {
    "no-co-authored-by": [2, "always"],
    "type-enum": [2, "always", ["feat", "fix", "refactor", "docs", "test", "chore", "perf", "ci"]],
    "subject-case": [2, "always", "lower-case"],
    "subject-full-stop": [2, "never", "."],
    "header-max-length": [2, "always", 72],
  },
};

export default config;
