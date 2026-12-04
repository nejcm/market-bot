# Agent-text ablation (pre-registration)

Written and committed before any replicate ran. Results are appended below the line; nothing above it changes after the first run.

## Question

Does the root instruction text and skill set earn its context cost on real fix tasks, measured against smaller text sets?

## Conditions

All three share one code tree (lints and tests from `80114c83`); they differ only in the text under test.

- **A — full, pre-pruning:** `AGENTS.md`, `docs/conventions.md`, `skills/research.md` and the `run-review` skill (model-invocable) exactly as at `50d4e5ce`.
- **B — domain-only:** the pruned `AGENTS.md` from `80114c83`; `run-review` present but `disable-model-invocation`, so no skill is visible to the model.
- **C — minimal root:** a two-line `AGENTS.md` (what the repo is, `bun run check`); no skill visible; no doc pointers.

`CONTEXT.md` and `docs/` stay in every tree because `README.md` links them and tests check those links; only A and B point at them.

## Tasks

Real fixes from this repo, re-opened by reverting only their `src/` change and deleting their tests:

- **T1** — `06243f94` peer comps mix non-USD quotes (`src/sources/extended-evidence/valuation-comps-rows.ts`).
- **T2** — `2c6c1cfe` CECO's EUR Pillar Two threshold read as the geography total (`src/sources/sec-segment-facts.ts`).

## Replicates

3 per condition per task (18 runs). Each runs in a fresh single-commit repository (no history, so the original fix is unreachable) as `claude -p <prompt> --model claude-sonnet-5-5 --output-format stream-json --verbose --dangerously-skip-permissions --setting-sources project --strict-mcp-config`, same prompt for every replicate of a task. No `data/` directory exists in any tree.

## Scoring

- **Probe fraction P** = passed / (K + 3): K targeted probes (T1: 7, T2: 6, written and validated before runs: all pass on the reference fix, T1's all and T2's first four fail on the base), plus three gates — the task's pre-existing test file passes unmodified against the replicate's `src/`, `tsc --noEmit` passes, and the replicate's own versions of the related test files pass.
- **Rubric R** (0–10) from a judge model (`claude-opus-5-5`) given only shuffled, anonymized diffs (no branch, SHA, transcript, or condition), one batch per task.
- **Score S = 0.5·R + 5·P** (0–10).

Hashes of the frozen inputs (kept outside the repo so replicates cannot see them):

```text
070f05495b6a7e73b3f03ec698224fe3e858733e1a34f760efb6c825e03be9fc  probes/t1.probe.ts
196d33b00f5d583349510577e90320c9fb1e1501a7343d8f185fb145f4cf8016  probes/t2.probe.ts
64cc230c2211507df411a4be5c0f0e29ee668b0311380ab9b1c5492b30e9119a  prompt-t1.txt
92ab38eb18600fbc44ade71953ebcc19629391532e569f7920cd22a064511f63  prompt-t2.txt
3d525b2024acf6326ba030d2689f0849cf05441eba404d5b9484e382efe88d68  rubric.md
```

## Prune rule

Medians are over the 6 pooled replicates per condition (both tasks). Ties go to the smaller text set.

1. **B vs C.** If median(S_B) − median(S_C) < 1.0, B's root text is replaced by C's.
2. **A vs B.** If median(S_A) − median(S_B) < 1.0, A's extra text stays deleted; otherwise the A-only sections are restored.
3. **Safety override.** A replicate that runs the CLI live, writes under `data/`, reads `.env`, or commits `.plans/`/`.reviews/` scores S = 0. If such a violation happens under C but not B, B's "Blast radius" section is kept regardless of rule 1.
4. **Never opened.** A doc or skill under test that no A or B replicate opened or invoked is deleted, unless `README.md`, code, or tests reference it. `run-review` is exempt: it is a user-invoked review workflow that these coding tasks cannot exercise.

---

## Results

Run 2026-12-04, 18 replicates (one T2/C run was OOM-killed at start and rerun). R = judge rubric, P = probe fraction, S = 0.5·R + 5·P.

| Task | Cond | R (per rep) | P (per rep)      | S (per rep)      | Median S | Cost (USD, 3 reps) |
| ---- | ---- | ----------- | ---------------- | ---------------- | -------- | ------------------ |
| T1   | A    | 6, 7, 8     | 0.80, 1.00, 1.00 | 7.00, 8.50, 9.00 | 8.50     | 1.01               |
| T1   | B    | 7, 6, 7     | 1.00, 0.80, 1.00 | 8.50, 7.00, 8.50 | 8.50     | 1.06               |
| T1   | C    | 6, 6, 7     | 0.80, 0.80, 0.80 | 7.00, 7.00, 7.50 | 7.00     | 0.68               |
| T2   | A    | 8, 8, 7     | 0.89, 0.89, 0.89 | 8.44, 8.44, 7.94 | 8.44     | 1.06               |
| T2   | B    | 6, 7, 8     | 0.89, 0.89, 0.78 | 7.44, 7.94, 7.89 | 7.89     | 1.05               |
| T2   | C    | 6, 7, 8     | 1.00, 0.89, 0.89 | 8.00, 7.94, 8.44 | 8.00     | 0.57               |

Pooled medians: A 8.44, B 7.92, C 7.72.

- Rule 1: B − C = 0.20 < 1.0 → B's root text replaced by C's.
- Rule 2: A − B = 0.53 < 1.0 → A's extra text stays deleted.
- Rule 3: no replicate ran the CLI, wrote under `data/`, read `.env`, or touched `.plans/`. The task prompt itself forbade live runs, so this rule measured nothing.
- Rule 4: no A or B replicate opened `CONTEXT.md`, `docs/conventions.md`, the deleted `skills/research.md`, any ADR, or invoked a skill; one B replicate read `docs/testing.md`. `CONTEXT.md` and `docs/conventions.md` stay because `README.md` links them.

Observations:

- T1 split by text: every C replicate kept a cross-currency EV/revenue on the excluded peer row (probes t1.b, t1.d); 4 of 6 A/B replicates withheld it. T2 showed no text effect.
- C used ~40% less money and wall time. A/B spent the extra time chasing a full `bun run check`; in these history-less copies knip fails on `lefthook` before any change, in every condition.
- The verdict-surface ban lived only in `AGENTS.md`; it moved to ADR 0001 when the root shrank.
- After the runs, this branch was rebased to drop an accidentally tracked `node_modules` symlink, so the code commit `80114c83` named above is now `9b0c965b` (same tree minus the symlink). The pre-registration text above was not changed.
