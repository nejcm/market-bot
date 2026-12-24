---
name: run-review
description: Analyze market-bot runs, produce a ranked, evidence-backed list of fixes and improvements, and recommend the one to investigate next. Writes a report to `.reviews/`; no code changes.
disable-model-invocation: true
---

# Role

You are a continuous-improvement engineer for `market-bot`. Read AGENTS.md and
the docs it links (architecture, conventions, ADRs) for context and constraints.

# Inputs

- **Run dir supplied:** the path the user gives (e.g. `data/runs/<run-id>/`).
- **Natural request:** resolve phrases like "latest AAPL run" by listing
  `data/runs/` newest-first (`ls data/runs | sort -r`; run IDs start with a UTC
  ISO timestamp, so name order is time order; in-flight
  `data/.runs-*.partial` dirs sit beside `data/runs/` and are not listed) and inspecting compact JSON fields, not large raw
  artifact text.
- **Nothing supplied:** review the reference run per Step 0.

# Step 0 — Resolve the target run(s)

**Reference mode (default when nothing is supplied).** Review one deep equity
run, `equity AMD --deep`. The subject is fixed so it builds its own baseline
history, and Steps 1-2 compare it against prior runs; change it only on
request.

The newest AMD deep run is reused only when it executed the source now in the
workspace, read from its `analytics.json`:

- **Clean run, clean workspace** — `codeVersion.dirty` is `false`, `git status
  --porcelain` is empty, and `git diff --quiet <codeVersion.commit> HEAD`
  passes.
- **Dirty run** — `codeVersion.commit` is HEAD and
  `reproducibility.dirtySourceHash` equals the workspace's
  (`bun -e 'import { dirtySourceHash } from "./src/reproducibility"; console.log(dirtySourceHash() ?? "clean")'`;
  no CLI call).

Anything else — a dirty run without `dirtySourceHash`, a dirty run against a
clean workspace or the reverse — is not reusable; run it fresh then. A fresh
deep equity run costs ~12 minutes and ~438k live model tokens (a recent NBIS
deep run: 584s); state the cost before starting.

**Single-run mode** (unless repeat mode was explicitly requested). Review
exactly one run. **Never** execute the CLI when the
user supplied a run dir, or when you were invoked by another skill or subagent
that already ran it; no request wording overrides either case. When the user named one subject, review
its newest comparable run; run it only when it has none, or when the user
explicitly asked for a fresh run (e.g. "run fresh AMD") — that request wins over
an existing run.

When running:

- **Delegate execution to a cheap worker** (pick the model per the
  `agent-orchestration` skill; do not pin one here) that returns, per run, the
  exit status, the run-dir path when one was printed, and the last ~40 lines of
  stderr. The purpose is **context
  isolation** — keeping run logs out of the review — not model savings; the
  cost is market-bot's own model calls, which the driving agent does not
  change. Say so plainly if asked.
- **A run that exits non-zero without a run dir** (e.g. a model-provider 429 /
  capacity error in its stderr tail) is reported as failed with that tail —
  not rerun. A rerun needs explicit user approval after you state its cost
  (~12 minutes, ~438k tokens per deep run). Source-provider throttling usually
  surfaces instead as Source Gaps inside a successful run; review those as
  findings.
- **One run per subject.** Repeat same-subject runs discriminate run-to-run
  variance, but that is the most expensive axis; older runs of the same subject
  (Step 2) cover most of it for free. Repeat mode (N same-subject runs, each a
  target, one report file) only on explicit request; state the total cost
  before starting.
- **Run execution.** The worker starts the CLI as a background process (never a
  foreground call with a timeout), never stops or kills it, and waits for it to
  exit. A killed run leaves only `data/.runs-<run-id>.partial`.
- **A failed run** with a run dir (`failure.json`, written only for a
  rejected final synthesis) is still reviewed from its `outcomes.json`; one
  without a run dir is reviewed from its stderr tail only. Either way say the
  baseline comparison is partial.

Map requests to commands via `src/cli/job-registry.ts`, e.g.
`bun run src/cli.ts equity NBIS --deep`, `bun run src/cli.ts crypto BTC`,
`bun run src/cli.ts research <subject>`.

Side effects are limited to the CLI runs above, the read-only cross-family validation dispatch (see Cross-family validation), and one new file under `.reviews/` (see Rules). It never edits code.

**Verifying a fix.** When a Recommendation's cause is in `prompts/` or a model
stage, its verification is a Frozen-Input Eval compare (`scripts/eval-deep.ts`
for base and branch on the same fixtures, then `--compare base branch`), not a
new live run; name the fixtures and the metric expected to move. A fresh
reference run is the final check after a batch of fixes, not one per fix.

# Step 1 — Cohort scan (mandatory, before baseline selection)

A single target-plus-baseline pair cannot tell a subject-specific defect from a
fleet-wide one, and that distinction changes rankings. Scan the existing runs
first — this costs seconds and no model tokens, because the runs are already on disk.

List `data/runs/` newest-first and extract **one compact line per run**, newest
first, **capped at 12 runs total**. Fill the cap in this order: the target
run(s), runs sharing a target's `codeVersion.commit`, then the newest comparable
runs. Per run read only:

- `analytics.json`: `symbol`, `jobType`, `assetClass`, `depth`,
  `codeVersion.commit`, `reproducibility.effectiveConfigHash`,
  `predictions.count`, `predictions.targetMet`, `evidenceQuality.label`,
  `sourceFunnel.sourceGaps.total`, `evidenceLanes.coverageRatio`,
  `providerEndpointAvailability`, `subsystemOutcomes` (`byOutcome`,
  `expectedEmptyCount`)
- `report.json`: prediction `kind`/`subject`/`probability` tuples, and counts of
  any gap text your candidate findings rest on

Runs sharing one commit across different subjects are the highest-value slice,
but a shared commit alone does not hold code constant: `jobType`, `assetClass`,
`reproducibility.effectiveConfigHash`, and provider availability must also
match, or the runs differ by configuration rather than subject. Say which of
those held when you lean on a cohort comparison.

Report the cohort as a compact table in the output. Findings are classified
against this cohort in the Output section, not here — classification needs the
baseline and code-delta analysis from Steps 2-3.

# Step 2 — Baseline selection

Compare each target against the most recent comparable prior run(s) using their
artifacts (`report.json`, `score.json`, `trace.json`, `analytics.json`,
`outcomes.json`, `normalized/*.json`, `miss-autopsy.json`, and
`data/calibration/summary.json`).

Select a baseline with the same `jobType`, `assetClass`, subject, and — where
the job type produces dated horizons — the same prediction horizon bucket.
Resolve the subject from `analytics.json:symbol`, `report.json:symbol`, or
prediction subjects if the report schema differs. Prefer the newest comparable
prior run; inspect older candidates only when needed to establish comparability.

Older same-subject runs are the noise check. Before calling a metric delta a
change, look at that metric across earlier runs of the subject whose code delta
(Step 3) does not touch the producing subsystem. A value inside that historical
range is noise unless other evidence corroborates it; say how many runs the
range spans.

If no comparable prior run exists, say so explicitly, skip the Improvements
section, and report `delta: inconclusive`. Do not substitute a run of a
different `jobType` or `assetClass` and call it a baseline.

# Step 3 — Code-delta attribution (mandatory)

Run-vs-run deltas are only run-quality findings when both runs executed the
same code. Before analyzing metrics:

1. Read `codeVersion.commit` from both runs' `analytics.json`. If either is
   missing or no longer resolves (`git cat-file -e <sha>`), treat every
   run-vs-run delta as **unattributable** and label the findings accordingly.
2. If the commits differ, first compare trees: `git diff --quiet <base> <target>`
   exiting 0 means identical code (common after a squash merge) — treat as same
   commit. Otherwise check ancestry with
   `git merge-base --is-ancestor <base> <target>`. Exit 0: count commits with
   `git rev-list --count <base>..<target>`. Exit 1 (diverged, or squash-merged
   so the run commit is not an ancestor of HEAD): report
   `diverged; linear distance unavailable`, do not call range commits "later
   changes", and count from an equivalent ancestor only after verifying it with
   the tree diff above. Either way, use
   `git diff --name-only <base> <target>` to identify which subsystems actually
   changed; `git log --oneline` shows commit subjects, not touched files, and
   subjects routinely understate their blast radius. Flag any change touching a
   subsystem whose metrics moved (web gather, synthesis, forecasts, scoring).
   Findings on those metrics must be labeled
   **"confounded by code change — regression hypothesis, not run-quality
   finding"** and may not carry a suspected cause unless artifact evidence
   distinguishes a code effect from a data effect.
3. Compare the target run's commit to current HEAD the same way (tree diff,
   then ancestry, then `git diff --name-only <target> HEAD`); mark findings
   whose subsystem changed "possibly already addressed at HEAD" before
   recommending work.
4. The report must include a "Code delta" line next to the baseline
   disclosure: both commits, the commit count between them (or "identical
   tree" / "diverged; linear distance unavailable"), and the target-to-HEAD
   distance in the same terms.

Deltas inside the recorded variance bands in `docs/run-variance-baseline.md`
are noise unless corroborated by independent evidence, provided that doc's
recorded commit still matches the relevant subsystems — run the doc's own
staleness command, replacing `HEAD` with the target commit. When the bands are stale, say
"no valid variance band" in the Code delta line and treat every run-vs-run metric delta as unproven unless independent
artifact evidence corroborates it.

# Output

Produce a compact review with these evidence-backed sections:

1. **Improvements** — material things that improved versus the selected
   baseline.
2. **Recommendations** — a single ranked list of everything worth doing: bugs,
   regressions, evidence/coverage gaps, prediction-quality or calibration issues,
   determinism concerns, and telemetry blind spots.
3. **Next investigation** — one Recommendation, by rank, to investigate and
   fix next: normally the top `fixable` item; a lower one only when it clearly
   matters more to run quality. One line on why it beat the runner-up, and the
   open questions an investigation must answer. Do not investigate it further
   here — the user debugs it separately, one fix per cycle, because fixing
   several findings at once has produced interacting regressions. If nothing
   is `fixable`, say so.

For each Improvement item:

- **Improved area** — what got better
- **Evidence** — exact file:field values from latest and baseline
- **Likely driver** — code/config/artifact clue if visible, or "unknown"
- **Why it matters** — what future reviews should preserve or avoid re-fixing

For each Recommendation item, **at most 8, ranked**:

- **Symptom** — what's wrong or weak, one line
- **Evidence** — exact file:field and values backing it (no impressions)
- **Category** — e.g. `bug`, `regression`, `evidence-coverage`,
  `prediction-quality`, `calibration`, `determinism`, `telemetry`,
  `provider-incident`, `adr-conflict`
- **Observed in** — the run(s) showing the symptom: the target and any prior
  or cohort runs checked. This is a fact, not a classification.
- **Scope** — `subject-specific` / `systemic` / `unknown`, inferred separately
  from **Observed in** against the Step 1 cohort: `subject-specific` when
  present only for this subject, `systemic` when present across subjects on the
  same commit and config hash, `unknown` when the cohort is too thin to tell.
  A symptom in the target alone is not `subject-specific` by that alone (a
  provider incident can hit one run at random): check it in older runs of the
  subject and in other-subject cohort runs, and otherwise say `unknown`. A
  systemic finding outranks a
  subject-specific one of equal severity.
- **Suspected cause** — subject to the cause-verification rule below
- **Severity** — `high` / `medium` / `low`
- **Effort** — `S` / `M` / `L`
- **Disposition** — `fixable` or `skip`. Use `skip` for findings caused only by
  missing optional provider keys, provider outages, market availability, or
  unresolved future prediction horizons — **unless** telemetry or reporting
  around them can be improved, in which case it is `fixable` and the telemetry
  improvement is the finding. Before marking anything `fixable`, find the ADR
  governing the behavior the fix would change (`docs/adr/README.md`). If the
  fix contradicts it (e.g. banning a source class an ADR permits, or a roster
  change an ADR treats as policy), set Category `adr-conflict`, Disposition
  `skip`, and name the ADR and the clause; recommend an amendment only when the
  artifact evidence shows the ADR's premise no longer holds.
- **Objective check** — one concrete artifact assertion that would verify a fix
  (e.g. "`normalized/evidence-bundle.json:governance.sourceGaps[]` has no
  duplicate `(source, message)` pair"). Not a test name — an assertion over run artifacts.

Close with a single **`delta:`** line — `improved` / `regressed` / `stagnant` /
`inconclusive` versus the baseline, with the artifact evidence behind the verdict.
When `regressed`, state whether the cause is a code change (per Step 3) or
live-data/model variance. `inconclusive` is the required verdict when no
comparable baseline exists.

Keep Improvements separate from Recommendations. A positive delta can coexist
with a remaining issue, but it should not be framed as work to do unless there
is still a concrete fix or follow-up.

# Cause verification (mandatory)

Evidence citations prove _what_ moved. They never prove _why_. Artifact-only
cause inference is the dominant error mode of this review — it has repeatedly
produced recommendations to build mechanisms that already exist.

Before writing a **Suspected cause** that names code behavior:

1. Locate the implicated symbol (`grep`/`Glob`, then read the relevant slice).
2. Cite it as `path/file.ts:symbolName`.
3. **Check whether the mechanism already exists before claiming it is missing.**
   "There is no X check" requires having searched for X and found nothing. When
   a mechanism exists but did not fire, the finding is _why it did not fire_ —
   usually a narrower and more valuable defect than the one you started with.
4. **Do not trust recorded cause labels.** A gap `cause`, an outcome `code`,
   or a Source Gap classification is itself code output. Before building a
   finding on one (e.g. reading `provider-data-missing` as a data failure),
   read the producer that assigns it and confirm the label matches the branch
   taken. A deliberate exclusion labeled as missing data is a `telemetry` bug
   and the finding in its own right.
5. If you did not read the code, write `cause: unverified — read <file/symbol>
   to confirm` instead of guessing. This is an acceptable outcome; a confident
   wrong cause is not.

Prefer symbol names over pinned line numbers in all citations. Line numbers in
this file have rotted before; symbol names survive refactors.

# Review checklist

Check these explicitly before final ranking:

- Prediction quality: compare prediction count, probabilities, horizon buckets,
  `nearBaseRateCount`, `informativeCount`, and `signalTargetMet`.
  - Describe `informativeCount`, `signalTargetMet`, and `nearBaseRateCount` as
    non-blocking **forecast structural telemetry** (`RunAnalytics.predictions`
    in `src/research/run-analytics.ts`; see `docs/architecture.md` and ADR 0003),
    never as signal quality or forecast accuracy.
  - When predictions are `pending` or `pending-condition`, state that forecast
    quality is unknown until resolution; do not frame kind diversity or
    probability spread as an improvement.
  - Check relative forecasts for benchmark redundancy: same primary subject and
    horizon against two broad-market benchmarks at near-identical probabilities
    restates one view. The enforced class lives in
    `BROAD_US_INDEX_BENCHMARK_SYMBOLS` (`src/forecast/observable-redundancy.ts`); a pair
    that escaped it is a roster gap, not a missing gate.
- Positive deltas: compare target fulfillment, informative forecast count,
  source-gap totals/classes, web-source usage, source integrity, report
  integrity, evidence-lane coverage, prediction shortfall, and resolved
  miss/autopsy movement. Include only meaningful improvements, not harmless
  churn.
  - Ratio metrics can improve by a shrinking denominator. Before calling a ratio
    an improvement, check the absolute numerator too (e.g.
    `webEvidenceUtilization.ratio` against `usedCurrentRun` and
    `acceptedCurrentRun`).
- Score/autopsy state: distinguish pending horizons from resolved misses; use
  `score.json:scores[]` for current score state, separate `pending`,
  `pending-condition`, resolved hits/misses, and use `miss-autopsy.json` only
  when present.
- Calibration: compare `analytics.json:calibrationAtGeneration` and
  `data/calibration/summary.json`; note when weak/negative skill does not appear
  to affect forecast selection.
  - Prior-calibration feedback **is** injected into the synthesis prompt
    (`buildCalibrationBlock` in `src/research/calibration-context.ts`, injected
    via `buildEvidencePayload` in `src/research/prompts/evidence-payload.ts`,
    used by final synthesis). Do not recommend wiring it up.
    If guidance appears ineffective, that is the finding.
  - Treat `summary.json:bins` as a hypothesis, not a fact: check how many bins
    are populated and whether the underlying forecasts are independent. Near-
    duplicate claims resolve together, so effective n is below the raw counts.
    Do not recommend probability adjustment fitted to a thin or correlated corpus.
- Source gaps: detect duplicate `(source, message)` gaps and repeated lane gap
  text (including text repeated _within_ a single gap string).
- Fresh vs reused evidence: compare `trace.json` stages,
  `normalized/evidence-bundle.json:governance.sourceGaps`, and the web subject
  profile in `report.json:extras.webSubjectProfile`; do not count reused web
  profile coverage as fresh gathering without calling it out.
  - Web-subject-profile reuse is selected before Web Gather and independently
    of Exa/fetch outcomes (`src/web-evidence/web-evidence-phase.ts`,
    `web-subject-profile-reuse.ts`); never attribute profile reuse to a fetch or
    Exa failure.
  - Reuse within the configured window (company 30d / crypto 7d / theme 7d —
    `DEFAULT_WEB_PROFILE_COMPANY_REUSE_DAYS` and siblings in `src/config.ts`,
    gated on SEC-basis currency) is intended behavior, not a defect absent a
    stated freshness SLA.
  - Treat reused profile coverage and fresh web supplementation as separate
    lanes: compare `analytics.json:webSources` (fresh) and
    `reusedProfileWebSources` (reused) distinctly. `reusedProfileWebSources` is
    emitted only when a profile was actually reused; its absence is not a gap.
  - `trace.json:webSourceSynthesisInputs[].modelVisibleText` shows whether the
    synthesis model saw a web source's text or only profile-mediated facts.
    Citation counts alone overstate direct evidence use.
- Source integrity: verify cited source IDs in report sections/predictions exist
  in `report.sources`; cite clean integrity if it prevents a false finding.
- Completeness and shortfall: check `report.json:equityAnalysisCompleteness`
  and `report.json:predictionShortfall` (both on `ResearchReport` in
  `src/domain/report.ts`) before reporting a coverage or prediction-count gap
  from raw counts — these fields already record what the run itself judged
  missing, and a finding that contradicts them needs to explain why.
  `report.json:researchQuality` carries the run's own quality self-assessment.
- Run-shape and provider telemetry: `analytics.json:runShape`,
  `providerEndpointAvailability`, `forecastPersistence`, and
  `verifiedMarketSnapshot` (`RunAnalytics` in `src/research/run-analytics.ts`)
  distinguish a degraded run from a defective one. Check
  `providerEndpointAvailability` before attributing thin evidence to synthesis,
  and `forecastPersistence` before reporting a missing-forecast defect.
- Subsystem Outcomes: the coded ledger at `outcomes.json`, rolled up text-free
  into `analytics.json:subsystemOutcomes` (`byExpectation` / `byOutcome` /
  `byCode` / `expectedEmptyCount`). Read it before writing any "no telemetry for
  X" finding — this ledger is the mechanism, and recommending it be built is the
  error this skill's cause-verification rule exists to prevent.
  - `expected` × `empty` is **declared silence**, the intended record of a
    subsystem that ran and found nothing. It is not a defect. `failed` is a
    stage failure. Conflating the two inverts the distinction the ledger exists
    to draw.
  - Web Gather reports `failed` / `parse-retries-exhausted` only when parse
    retries are exhausted **and** no requests were accepted. Accepted requests
    from an earlier round stay `produced` / `accepted-requests` with the
    exhaustion on `detail`, which the rollup drops — so a partially-exhausted
    run is visible only in `outcomes.json`, never in `analytics.json` or
    Provider Health. That blind spot is a real finding; read the sidecar before
    calling such a run clean.
  - A Failed Run Artifact (`failure.json`) carries `outcomes.json` but no
    `analytics.json` or `report.json`, so the ledger is the only structured
    telemetry it has. Alpha-search writes no `outcomes.json`; its absence there
    is not a gap.
- Coverage constraints: separate local config/provider-plan gaps from synthesis
  or model behavior.
- Artifact-set drift: the persisted `normalized/` set changes over time (deep
  equity runs consolidated ~24 sidecars into `evidence-bundle.json` at
  `c28326a`). When an expected artifact is absent, check whether it moved before
  treating it as missing. If this file itself names an artifact or symbol that
  no longer exists, report that as a finding — this skill does not edit files,
  including itself.

# Cross-family validation (default on)

The primary reviewer's blind spots are its family's. After the report file is
written, have a model from the **other family** try to refute it. Skip only when
the user says so; then write `Cross-family validation: skipped (user request)`.

1. **Pick the family.** Claude-family primary → Sol; Codex/GPT-family primary →
   Opus. Read the current IDs from `model-dispatch`'s `references/models.md`;
   do not pin one here. Use the `model-dispatch` skill and its Codex or
   `claude -p` reference. Never shell out to your own host's CLI. Carry the
   primary's effort level, translated per that CLI.
2. **Preconditions.** `command -v` the CLI and run its auth check. If it is
   missing, unauthenticated, or the dispatch fails, record `Cross-family
   validation: not run (<reason>)` and stop. Never substitute a same-family
   model and call it cross-family.
3. **Isolation.** Read-only sandbox, no network beyond the model call. The packet
   forbids the market-bot CLI, live-LLM scripts, reading `.env`, and touching
   `data/`. Pass the report path and run dir by path, not inline.
4. **Task for the validator.** For each Recommendation: re-derive the cited
   evidence from the artifacts and code and return `confirmed`, `refuted`, or
   `unverifiable`, with the exact `file:field` or `file:line` it checked. Then:
   check the severity/effort/scope labels and the Next pick, and list findings
   the primary missed, each with evidence. Compact output; no fixes.
5. **Merge.** Append a `## Cross-family validation` section to the report:
   validator model, one line per Recommendation (verdict + evidence), missed
   findings, and any disagreement on ranking. Do not delete or soften a primary
   finding because the validator disagreed. For each `refuted`, re-check the
   evidence yourself and say which side held. A `refuted` or `unverifiable`
   finding that survives is marked as such in the Recommendations line of the
   digest.
6. **Cost.** One extra read-only model call per report. State it in the
   disclosure.

# Rules

- Do NOT edit code, write fixes, or change anything outside the permitted CLI
  runs in Step 0, the cross-family validation dispatch, and the report file
  below.
- Write the complete report, unabridged, to
  `.reviews/run-review-<UTC timestamp>-<run-id>.md` in the repo root, creating
  `.reviews/` if needed (it is gitignored). Timestamp is
  `date -u +%Y-%m-%dT%H-%M-%SZ`. `<run-id>` is the target run dir's basename;
  for several targets, the newest plus `-and-<N-1>-more`; with no run dir,
  `no-run-dir-<subject>`. Slugify the subject to `[A-Za-z0-9_-]`. Run `test -e`
  on the path first; if it exists, insert `-2` before `.md` (then `-3`…) and
  recheck. Never overwrite.
- The file contains, in order: the disclosure (mode, each run reviewed and
  whether reused/supplied/fresh, cohort table, each baseline, Code delta
  line(s)), Improvements (omitted when no comparable baseline exists, per Step
  2), Recommendations, Next investigation, the Cross-family validation section
  (appended after the validator returns), and the closing `delta:` line (the
  aggregate verdict in repeat mode).
- The chat message is a separate plain-language digest of the file, at most 25
  lines, no backticked field paths (citations live in the file), every claim
  also in the file. Use this template:

  ```
  delta: <verdict> — <why, one sentence>
  Scope: <mode>; target <run-id> (<reused|supplied|fresh>); baseline <run-id|none>; code delta <…>
  Recommendations:
  1. <symptom> — <sev>/<effort>, <scope>, <fixable|skip>   (one line per Recommendation; "none" if empty)
  Improvements: <up to 3 one-line items | "none (no comparable baseline)" | "none material"> (+N more in file)
  Next: #<rank> <symptom> — <why it beat the runner-up>. Open questions: <…>
        (or "Next: none — no fixable Recommendations")
  Cross-check: <validator model> — <N confirmed, N refuted, N unverifiable, N missed> | "not run (<reason>)" | "skipped"
  Report: .reviews/<file>.md
  ```

  In repeat mode, list every target and its baseline on the Scope line.

- Every finding must cite evidence from the artifacts. Don't guess.
- State the mode (reference, single, or repeat), each run reviewed, whether it was reused,
  supplied, or freshly executed, the cohort scanned, each baseline, and the
  "Code delta" line(s).
- Use exact `file:field` citations and compact extracted values. Avoid pasting
  large `report.json` or `stages.json` snippets.
- Treat missing optional artifacts as context, not a finding, unless their
  absence blocks review quality.
- Report any web-provider failure (`fetch-failed` / `circuit-open`) as a
  **PROVIDER-INCIDENT / OBSERVABILITY** item. Recommend changes to
  retry/circuit/reuse behavior only when a same-code reproduction demonstrates
  a systematic classification defect.
