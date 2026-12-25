# Architecture Decision Records

Why the project is the way it is, for the decisions that are hard to undo. What the code does lives in the code, [architecture.md](../architecture.md) and [CONTEXT.md](../../CONTEXT.md).

| ADR                                                 | Decision                                                      |
| --------------------------------------------------- | ------------------------------------------------------------- |
| [0001](./0001-research-only-boundary.md)            | Saved output is research only: no advice, no verdicts         |
| [0002](./0002-platform-and-persistence.md)          | Bun only; run files are the record and SQLite is a copy       |
| [0003](./0003-forecasts-scoring-and-calibration.md) | Forecasts are scored by code under rules fixed in advance     |
| [0004](./0004-evidence-and-model-stage-pipeline.md) | Code owns what can be checked; a gap beats a wrong number     |
| [0005](./0005-testing-and-replay.md)                | Replays check invariants, never output snapshots              |
| [0006](./0006-non-sec-issuer-coverage.md)           | Figures from web pages need a source span that code can match |

## Conventions

- Write an ADR only when the decision is hard to reverse, surprising without context, and a real trade-off. Anything else goes in a one-line comment, a test, or the other docs.
- Keep it to the context, the decision and the reason. Add rejected options or consequences only if they stop someone from undoing the decision.
- Edit a record while its decision stands. When the decision changes, write a new record that names the old approach and why it was dropped, and delete the old one.
- Numbers are never reused, so gaps are normal. 0007 (Lead Theses) is now part of 0001.
