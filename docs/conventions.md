# Conventions

## Code style

- **Immutability.** `readonly` fields, return new objects, never mutate inputs.
- **Explicit types on public exports.** Locals can be inferred.
- **`unknown`, never `any`** (lint-enforced). Narrow with type guards.
- **`interface`** for object shapes, **`type`** for unions/intersections/tuples.
- **Custom runtime validation at boundaries.** Validate untrusted reads with type guards (`isRecord`, `readString`, `readNumber`); see `src/report/schema.ts` and `src/guards.ts`. No Zod dependency.
- **Early returns** over deep nesting (>4 levels is a smell).
- **Name your magic numbers.** Pattern in repo: `MAX_SCORE_ATTEMPTS`, `SCORE_FILE`.
- **No new comments** (lint-enforced by `market-bot/no-new-comments`). Delete a comment that repeats the code, and
  record a decision in an [ADR](./adr/README.md). The rule still allows:
  - tool directives (`oxlint-disable`, `eslint-disable`, `@ts-*`, `svelte-ignore`, `/// <reference`) and shebangs,
    because tools read them;
  - `Why:` for a non-obvious reason or trap at one place in the code, too local for an ADR, at most two lines;
  - `Shortcut:` for a known limit and when to fix it, at most two lines;
  - a comment line that starts with a link.

  Older comments are counted per file in `scripts/lint/comment-baseline.json`. A file may not exceed its count,
  and when it drops, lint asks you to lower the number. The rule counts lines, so it cannot see one old comment
  swapped for a new one, and it does not see `.css` or `.html` files.

## Testing

See [testing.md](./testing.md) for test commands, fixture replay setup, eval mode,
and fixture recording.

- Add tests in the same change as the code. TDD preferred for fixes.
- **AAA structure** (Arrange / Act / Assert) with descriptive names.
- **Mock at the source adapter seam**, not at `fetch`.
- Static run fixtures are the exception to the usual unit-test seam: they mock only HTTP `fetch`
  and `ModelProvider.generate` so the real source adapters, cache, normalization, orchestration, and
  report assembly run.
- The fixture runner lives in `src/replay/fixture-run.ts` (eval batches in `src/replay/eval-run.ts`) so
  replay and eval scripts never import `tests/`; fixture assertions stay under
  `tests/support/run-fixtures/`, and the corpus modules and financial invariants that scripts
  also use live in `src/corpus/`. Tests
  should only load fixtures, run them, and assert invariants.
- Fixture replays assert invariants, never byte-exact output
  ([ADR 0005](./adr/0005-testing-and-replay.md)). A behavior worth keeping gets
  its own assertion.
- Tests claiming to verify a producer/consumer contract must obtain producer-owned artifacts by
  calling the writer, not by hand-building an object literal matching the reader's expectations;
  otherwise the test proves only that the reader accepts what the test author believes the writer
  emits. A focused unit test of a reader's own logic may construct its input.
- `tests/web-subject-profile-reuse.test.ts`, test `reuses an FPI profile from the filing evidence
  collection path`, is the model: it calls `executeEvidenceRequestTool` with a raw SEC submissions
  payload and asserts on what the tool actually returns.
- Builders in `tests/support/fixtures.ts` remain correct for inputs the system does not produce
  (commands, config, provider payloads); they are not a licence to synthesize an artifact the system
  writes.
- Do not loosen an assertion to make a flaky test pass — find the cause.

## Releases

Every push to `master` runs `.github/workflows/release.yml` → `scripts/release.ts`. It reads conventional commits since the last `v*` tag: `feat` → minor, `fix`/`perf` → patch, `!` or a `BREAKING CHANGE:` footer → major; `docs`/`test`/`chore`/`ci`/`refactor` alone release nothing. A release bumps `package.json`, prepends `CHANGELOG.md`, commits `chore(release): vX.Y.Z` and tags `vX.Y.Z`; the workflow skips that commit. Preview with `bun run scripts/release.ts --dry-run`. The push needs a `RELEASE_TOKEN` secret (PAT or app token allowed to bypass branch protection).
