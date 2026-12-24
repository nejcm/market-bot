# Contributing

Thank you for your interest in contributing. By submitting a pull request, you agree that your contributions are licensed under the project's [MIT license](./LICENSE).

## Setup

```sh
bun install
bunx lefthook install
```

`lefthook install` wires up the git hooks. You only need to do this once per clone.

The Bun version is the `packageManager` field in `package.json`; CI reads it from there. `bun run typecheck` and the `pre-push` hook also need Node 20.16 or later on `PATH`, because TypeScript runs the Svelte content mapper with `node`.

`svelte-check` removes the `*.svelte` declaration from `node_modules/svelte/types/index.d.ts`, and `bun install` does not restore it. If `bun run typecheck` cannot find `.svelte` modules on a commit from before TypeScript 7, run `rm -rf node_modules/svelte && bun install`.

## Development scripts

| Script              | What it does                                                                    |
| ------------------- | ------------------------------------------------------------------------------- |
| `bun test`          | Run all tests                                                                   |
| `bun run typecheck` | TypeScript type-check (no emit)                                                 |
| `bun run lint`      | Lint with oxlint (errors only block)                                            |
| `bun run lint:fix`  | Lint and auto-fix                                                               |
| `bun run fmt`       | Format with oxfmt                                                               |
| `bun run fmt:check` | Check formatting without writing                                                |
| `bun run knip`      | Find unused exports and dependencies                                            |
| `bun run audit`     | Check for high-severity vulnerabilities                                         |
| `bun run check`     | Run fmt, lint, fmt:check, typecheck, knip, app:build and test:coverage in order |
| `bun run app`       | Build and serve the Research Console                                            |
| `bun run app:dev`   | Start the console API and Vite dev server                                       |

## Git hooks (via lefthook)

| Hook         | What runs                                         |
| ------------ | ------------------------------------------------- |
| `pre-commit` | oxlint --fix and oxfmt on staged files, re-staged |
| `commit-msg` | `scripts/commit-msg.ts` (conventional commits)    |
| `pre-push`   | typecheck + bun run test:coverage                 |

## Commit message format

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>: <description>
```

Allowed types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`.

Rules: lowercase subject, no trailing period, max 72 characters.

## CI

All CI jobs must pass before merging: **checks** (lint, format, knip and audit; each runs even if another fails), **typecheck**, **test**. **test** merges the three test shards: it fails when a shard fails, a test file did not run exactly once, or merged coverage is below 80%.

## Security

Report vulnerabilities privately — see [SECURITY.md](./SECURITY.md). Do not open public issues for security-sensitive findings.
