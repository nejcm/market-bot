# market-bot

Bun + TypeScript CLI that turns public market data into sourced research artifacts with measurable predictions, scoring, and calibration. The Svelte Research Console in `app/` reads those artifacts. Domain terms: [CONTEXT.md](./CONTEXT.md) — use them verbatim. Map: [docs/architecture.md](./docs/architecture.md). ADR index: [docs/adr/README.md](./docs/adr/README.md).

Enforced by checks, not prose: lint, format, types, unused exports, coverage, commit format, research-only wording (`src/domain/research-language.ts`), env-var docs, fixture listing, doc links, toolchain (`tests/repo-guardrails.test.ts`). `bun run check` is the only result you may report as passing; run it in the foreground with a 600000 ms timeout. Never `--no-verify`.

## Blast radius

Live runs cost real money (a deep equity run ≈ 3.5 min, ≈ 380k tokens).

- Never run the CLI to "check something". Read a saved run under `data/runs/` or replay a fixture; pick the narrowest loop from [docs/testing.md](./docs/testing.md#choosing-the-iteration-loop). Live-LLM evals (`--yes`) only with my approval per batch; never run the fixture recorder.
- Never delete or prune under `data/`, never read or echo `.env`, never kill a running CLI process.
- `.plans/` and `.reviews/` are my working files: write there only when asked, never commit or paste them.

## Research-only

No buy/sell/hold calls, sizing, verdicts, fair values, targets, scores, grades, or ranks of attractiveness ([ADR 0001](./docs/adr/0001-research-only-boundary.md)). Ordering by an observed quantity is fine; show component checks, never one number that sums them up. The language gate scans model-authored prose only; quoted source text is exempt and that list is closed (amending it needs an ADR). Predictions must be resolvable from public price data ([ADR 0003](./docs/adr/0003-forecasts-scoring-and-calibration.md)).

## Priorities

Long-term fundamental research where every number is traceable and every unknown is declared. On conflict: correct > sourced (source ID, period, as-of, unit, currency) > complete or declared as a Source Gap > fresh > forecasts > presentation. A wrong number is worse than a missing one.

- **Absence is a finding.** Missing data becomes a declared Source Gap, never a silent omission. `undefined` ≠ `[]`. Keep empty rows for the source-id traversal; only renderers skip. Test every off-path.
- **Not meaningful beats nonsense.** Negative-EPS P/E, near-zero-revenue margins, EV for banks: withhold with a reason. Never divide across currencies, periods, or accounting scopes; never use data published after `infoCutoff`. Deviations from textbook formulas are named in the metric's `label`/`basis`.
- **Code or model.** Code owns stable, checkable facts, formulas, units, periods, and reconciliation. A model owns what varies by issuer (labels, scope, prose, classification). If every new case needs another rule or allowlist, hand it to a model; code verifies model values against their quoted source. What cannot be proven becomes a gap.
- ADRs are followed by default. To deviate, name the ADR and update or supersede it in the same change.

## Hit every surface

The recurring defect is a change that lands only on the path you tested (`684e454`). An evidence field walks collector → `src/research/extended-evidence-projections.ts` → `src/report/report-extras-contract.ts` (read its header) → schema → `src/report/markdown-*.ts` → source-id walk → `app/client/` view model and component → index projection. When done, state for the Console, fixture invariants (`tests/support/run-fixtures/assertions.ts`), and prompt baseline whether each changed or why not. New domain term → `CONTEXT.md` in the same change.

## Fix workflow

For value, metric, or behavior issues (not typos):

1. Reproduce from saved artifacts or a replay; check the run's `codeVersion` first.
2. Establish correct with a cited source (textbook/SEC/FASB definition, primary filing, expected value).
3. Fix at the first stage where the value diverges, once, in shared code; never patch downstream or add a guessing heuristic.
4. Write a failing test first; pin corrected values with issuer, period, and filing. Cover off-paths and edge cases (negative, zero, missing, mixed currency, depository issuers).
5. SEC parser changes: diff `bun run sweep:sec` before/after. Projection/report changes: diff `bun run sweep:report`. Explain every changed value in the commit body.
