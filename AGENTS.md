# market-bot

Bun + TypeScript research CLI; the Svelte console lives in `app/`. Verify with `bun run check` (foreground, 600000 ms timeout). For the full suite alone use `bun run test`, which runs files in parallel; plain `bun test` takes about three times as long.

Read first: [CONTEXT.md](./CONTEXT.md) (glossary), [ADR index](./docs/adr/README.md), [testing](./docs/testing.md) (and [fixing a wrong value](./docs/testing.md#fixing-a-wrong-value)), [financial data rules](./docs/financial-data.md), and for new fields the [producer-to-consumer contract](./docs/architecture.md#producer-to-consumer-contract).

## Safety

Live runs cost real money and `data/` holds state that costs provider calls to rebuild.

- Never run the CLI to "check something". Read an existing run under `data/runs/` or replay a fixture ([testing](./docs/testing.md#choosing-the-iteration-loop)).
- Live-model fixture runs (`scripts/eval-deep.ts`, `scripts/replay-fixture-run.ts --live`) need my explicit approval per batch: run without `--yes` first for the estimate. Never run the fixture recorder (`scripts/record-fixture-run.ts`); it can capture secrets into cassettes.
- Never delete or prune under `data/` (`cache prune`, `index rebuild`, `history rebuild` included; none of them asks for confirmation). Ask instead.
- Never kill a running CLI process; the spend is already sunk.
- Never read or echo `.env`; `.env.example` has the names. No secrets in code, tests, or fixtures.
- Never bypass hooks (`--no-verify`). Fix the root cause.

## Working artifacts

`.plans/` and `.reviews/` are working files for me, not repo records: write there only when asked, never `git add -f` them, and never paste them into a commit or PR body. The `run-review` skill runs only when named (`/run-review` in Claude Code, `$run-review` in Codex).
