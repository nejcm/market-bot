# Replays check invariants, never output snapshots

Approving a large output snapshot by its hash does not show that the output is right. Replays instead run the real pipeline offline, faking only HTTP `fetch` and `ModelProvider.generate`, and check things that must always hold: totals foot, periods match, every citation resolves. The cost is that a change which breaks no invariant is invisible to CI, so behavior worth keeping needs its own assertion.

- **A newer schema version is never cast to an old one.** Before a reader accepts another version, discriminate its return type or migrate it.
- **No exceptions per fixture.** When an invariant fails, fix the bug or narrow the rule by something true of all filings. Skip lists would turn invariants back into snapshots.
- **Prompt text is the one pinned snapshot.** It is input, not output, and a change to it should be deliberate. Replays do not prove that a new prompt works; frozen-input evals do.
- **SEC sweep ledgers are for review.** Explain the differences between two of them; never commit one or gate CI on its hash.
- **Strict replay fails on anything it did not record.** Otherwise a replay could quietly use today's data. Recorded absence and a missing recording are different.
- **Captures must be safe to keep.** They are redacted and scanned for secrets before publishing. A failed capture is thrown away and never harms the research run.
- **Evals never write to `data/runs/`**, and live ones need explicit approval because they cost money.
- **Deleting a pipeline stage is a human decision.** It needs paired, judged samples that meet the rule written in [testing.md](../testing.md#stage-deletion-rule-pre-registered) before any sample is run.

Mechanics are in [testing.md](../testing.md).
