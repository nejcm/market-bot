# Run Type Flow Reference

This document describes how each CLI run type is parsed, configured, which data it
collects, which model stages it executes, and what artifacts it produces.

## 1. Common Infrastructure

### Run Type Registry

The eight research/analysis run identities are declared in
`src/domain/run-types.ts` via `RUN_TYPE_REGISTRY`. The registry still includes
legacy `daily` and `weekly` for artifact/history compatibility, but the public
CLI parser normalizes new `daily` / `weekly` invocations into canonical
`market-overview` commands with a `legacyAlias`.

| Run Type          | Asset Handling         | Depth Flag | Instrument | Web Gather | Deep Packets | Synthesis Report |
| ----------------- | ---------------------- | ---------- | ---------- | ---------- | ------------ | ---------------- |
| `market-overview` | `--asset` required     | yes        | no         | no         | no           | yes              |
| `daily`           | legacy alias           | yes        | no         | no         | no           | yes              |
| `weekly`          | legacy alias           | yes        | no         | no         | no           | yes              |
| `equity`          | implied equity         | yes        | yes        | yes        | yes          | yes              |
| `crypto`          | implied crypto         | yes        | yes        | yes        | no           | yes              |
| `alpha-search`    | fixed `--asset equity` | yes        | no         | no         | no           | no               |
| `research`        | implied equity         | no         | no         | yes        | no           | yes              |
| `forecast-grid`   | none (watchlist)       | no         | no         | no         | no           | no               |

Operational commands (`score`, `score-repair`, `calibration`, `cache-prune`, `provider-health`,
`history-*`, `index-rebuild`, `ticker-check`) are not research run types.

### Config Resolution

Run params resolve via the fallback chain in
`src/config/runs/resolver.ts`:

1. `CODE_DEFAULTS` (code defaults in `src/config/runs/profiles/shared.ts`).
2. `AppConfig` env overrides (`quickModel`, `synthesisModel`, and provider/role-specific reasoning efforts).
3. Profile block from `src/config/runs/profiles/*.ts`.
4. The profile's `deep:` sub-block when `depth === "deep"`.

Prediction Shortfall is measured against `targetPredictions`; no follow-up pass requests
more Predictions once the report validates.

Run key mapping (`toRunKey`):

- `equity` / `crypto` &rarr; `equity` / `crypto`.
- `research` &rarr; `research-equity`.
- `market-overview` &rarr; `market-overview-{assetClass}`. Deprecated
  `daily` / `weekly` CLI invocations are normalized before config resolution.

### Source Collection

`collectSources(command, sourceOptions, { peerUniverse })` in
`src/sources/collector.ts` is called for every research run. It:

1. Creates a `CollectContext` with API tokens, timeouts, retry delays, and cache
   options.
2. Uses `SourceRegistry` (`src/sources/registry.ts`) to pick adapters per asset
   class:
   - `marketDataFor` — primary market data (Yahoo for equity, CoinGecko for
     crypto).
   - `supplementalMarketDataFor` — supplemental market data (Massive, etc.).
   - `newsFor` — news adapters.
   - `extendedEvidenceFor` — SEC/FRED/Tradier/Glassnode/etc.
   - `marketContextFor` — macro context (FRED).
3. Sequences collection differently:
   - Market-update and ticker runs collect market data **before** news so movers
     or resolved instrument identity can steer news selection.
   - Research runs resolve registry-based news relevance targets in parallel.
4. Runs post-collection enrichment:
   - Verified market snapshot and canonical instrument identity.
   - Valuation evidence, financial lens, business framework.
   - Yahoo fundamentals.
   - Earnings setup + implied move (deep equity tickers only).

### Orchestrator Pipeline

For synthesis-report runs, `runResearchJob` in
`src/research/orchestrator.ts` executes:

1. Build initial `ResearchContext` (market regime, depth profile, calibration
   context).
2. Load historical context.
3. Merge deterministic **SEC and Tradier packets** (deep equity tickers only).
4. Run the **web-gather loop** (all thematic research runs, plus deep runs whose
   run type supports web gather, Exa key present, budgets positive).
5. Run **web-subject-profile extraction** on gathered web sources.
6. Reconcile business framework with web subject profile if possible.
7. For market-update runs: spotlight selection, mover ranking, market-update
   delta.
8. Build the **source plan** and assess **evidence quality**.
9. Select all eligible and mandatory Domain Playbooks deterministically &rarr; specialist-analysis &rarr; coverage panels
   &rarr; critique &rarr; final-synthesis.
10. Optional **forecast-disagreement** stage (deep runs with challenger models).
11. Build trace, analytics, render markdown, persist artifacts.
12. The CLI then runs a **score pass** for synthesis-report research runs and
    updates the run artifact index.

---

## 2. `market-overview`

### CLI

```sh
market-bot market-overview --asset equity|crypto [--horizon 1-20] [--deep] [prompt]
```

- `--asset` is required.
- `--horizon` is optional; default is 15 trading days.
- `prompt` is an optional positional steering phrase.

Command shape: `MarketOverviewCommand` with `jobType: "market-overview"`,
`assetClass`, `depth`, `horizonTradingDays`, optional `prompt`, and optional
`legacyAlias`.

### Config

Resolves to run key `market-overview-{assetClass}`:

- `market-overview-equity` profile.
- `market-overview-crypto` profile.

| Param                      | Brief                                                                                                | Deep                 |
| -------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------- |
| `minimumKeyFindings`       | 3                                                                                                    | 5                    |
| `minimumScenarios`         | 1                                                                                                    | 3                    |
| `targetPredictions`        | 2                                                                                                    | 3                    |
| `defaultPredictionHorizon` | 15                                                                                                   | 15                   |
| `predictionSubjects`       | Equity: SPY, QQQ, ^VIX, DGS10, DGS2, T10Y2Y, FEDFUNDS, CPIAUCSL, UNRATE, DTWEXBGS. Crypto: BTC, ETH. | Same as brief.       |
| `focus`                    | market regime, movers, narratives, catalysts, risks, source gaps                                     | + cross-asset themes |
| `analystStyle`             | concise brief                                                                                        | fuller analyst-style |
| `targetKindMix`            | Equity: relative/macro/volatility. Crypto: relative/range.                                           | `minNonDirection: 2` |

### Data Collected

- Market snapshots for the asset class (Yahoo for equity, CoinGecko for crypto).
- Supplemental market data (Massive for equity).
- News, ranked by relevance to top movers.
- Market context / macro indicators (FRED) for equity market overviews only.
- No instrument-level extended evidence (SEC filings, options IV, earnings).
- No verified market snapshot, no identity resolution, no earnings setup.

### Model Stages

- Planned stages: `specialist-analysis`, coverage panels (deep only),
  `critique`, `final-synthesis`.
- Deep coverage panels for market updates:
  `regime-context-analysis`, `mover-theme-analysis`.
- Optional user steering prompt is injected into spotlight-selection and
  final-synthesis.
- Spotlight selection runs: the model selects top movers from ranked candidates.
- Market-update delta is computed against prior runs.

### Predictions

- Allowed subjects = `predictionSubjects` from config.
- The emission gate rejects predictions whose subject (or primary instrument for
  relative forecasts) is not in that set.
- Target predictions: 2 brief / 3 deep.

### Output Artifacts

Standard research artifacts (report, markdown, trace, analytics, stages, source
plan, evidence lanes, source ledger, historical context) plus market-update
extras: spotlights, movers, market-update delta, and catalyst calendar.

---

## 3. `daily` and `weekly` (Legacy Market Update)

### CLI

```sh
market-bot daily --asset equity|crypto [--deep]
market-bot weekly --asset equity|crypto [--deep]
```

- `--asset` is required.
- No `--horizon` flag.

CLI parse result: canonical `MarketOverviewCommand` with
`jobType: "market-overview"`, fixed `horizonTradingDays`, and
`legacyAlias: "daily" | "weekly"`. Old persisted artifacts can still carry
`jobType: "daily"` or `"weekly"` and remain readable through artifact/history
paths.

### Config

Both map to `market-overview-{assetClass}` profile (same as
`market-overview`). The horizon is fixed:

- `daily` &rarr; 5 trading days.
- `weekly` &rarr; 15 trading days.

For new CLI and Research Console runs, `resolveRunParams` receives the
canonical market-overview command and uses `horizonTradingDays` for
`defaultPredictionHorizon`. Legacy `daily` / `weekly` values remain valid only
as persisted `JobType` values on artifact/history read paths.

### Data and Stages

Identical to `market-overview` except:

- `horizonTradingDays` is fixed.
- Trace and report extras record `legacyMarketUpdateAlias: "daily" | "weekly"`
  on new alias-invoked runs. Read paths still map old `marketUpdateCadence`
  artifacts into horizon buckets.
- Horizon bucket is derived from the fixed horizon.

This is the legacy alias path per ADR 0004 (market-overview fold).

---

## 4. `equity` (Single Ticker)

### CLI

```sh
market-bot equity <symbol> [--deep]
```

- Symbol is required as a positional argument.
- `--asset` is not allowed because it is implied to be `equity`.

Command shape: `InstrumentCommand` with `jobType: "equity"`,
`assetClass: "equity"`, `symbol`, and `depth`.

### Config

Run key `equity` &rarr; `INSTRUMENT_RUN_PARAMS` profile in
`src/config/runs/profiles/shared.ts`.

| Param                      | Brief                                | Deep                                    |
| -------------------------- | ------------------------------------ | --------------------------------------- |
| `minimumKeyFindings`       | 4                                    | 6                                       |
| `minimumScenarios`         | 1                                    | 3                                       |
| `targetPredictions`        | 3                                    | 3                                       |
| `defaultPredictionHorizon` | 5                                    | 5                                       |
| `predictionSubjects`       | `[symbol]`                           | `[symbol]`                              |
| `focus`                    | thesis, evidence, risks, data gaps   | + catalysts, bull/bear cases, scenarios |
| `analystStyle`             | concise brief                        | fuller analyst-style                    |
| `targetKindMix`            | relative/range, `minNonDirection: 1` | `minNonDirection: 2`                    |

### Data Collected

- Market snapshot for the ticker plus a benchmark snapshot.
- Live **Ticker Regime Context** from broad equity breadth proxies (`SPY`,
  `QQQ`, `IWM`, `DIA`) and volatility gauges (`^VIX`, `^VIX3M`).
- Supplemental market data.
- News relevance targets = the ticker symbol (plus display name if available).
- Extended evidence:
  - SEC EDGAR filings.
  - FRED macro indicators.
  - Finnhub corporate events.
  - Tradier options IV / term structure.
  - Valuation evidence.
  - Financial lens.
  - Business framework.
- Verified market snapshot (Yahoo OHLCV + indicators) for equity tickers.
- Canonical instrument identity.
- Earnings setup + implied move (deep only).
- Deep equity tickers also enable deterministic **target SEC**, **Tradier**, and
  **peer packets**, plus peer-universe fallback for valuation comps.

### Deterministic Deep-Equity Packets

Enabled only for deep `equity` runs. The target SEC packet fetches the CIK map,
company facts, and submissions once, then retrieves the latest 10-K, a newer
10-Q, and eligible recent 8-K/6-K filings. Dependent statement, history, lens,
financing, ownership, valuation, and framework derivations consume that shared
packet and are suppressed with typed gaps when it fails.

When Tradier and the retained evidence-request compatibility limits are
configured, one Tradier packet fetches expirations once, fetches each unique
event/7/30/60/90-day chain once, and derives 30-day IV, event implied move, and
term structure without a model decision. One Yahoo/SEC packet is collected per
valuation peer. US-only packets short-circuit for international listings. Equity
runs pass the Identity Gate first: an unresolved or ambiguous code, or a non-SEC
listing without an Exa key or with Web Gather disabled, stops before any model stage; a non-SEC listing runs
Web Gather at brief depth too.

### Web-Gather Loop

Enabled for deep `equity` runs when an Exa key is present and budgets are
positive. If budgets are positive but the Exa key is absent, the run continues
degraded and emits a `search-unavailable` `SourceGap`. Subject kind = `company`.
Searches and fetches must mention the company symbol or display name.

Exa is the primary web-gather provider. When a configured Exa search/fetch
hard-fails or returns empty/thin results, a configured Firecrawl fallback may
serve the same request (fallback-only — it never substitutes for a missing Exa
key). The web-gather audit records attempted providers, the served provider,
and the fallback reason. Stage-1 gather also rejects `background` and `current-subject` searches
that duplicate business-profile sections already covered by the deterministic SEC 10-K/10-Q
packet unless a recency, corroboration, or explicit-gap rationale is given; `news` and `market`
searches are exempt (see [ADR 0004](./adr/0004-evidence-and-model-stage-pipeline.md)).

### Model Stages

- Planned stages: `specialist-analysis`, `instrument-evidence-analysis`,
  `market-behavior-analysis` (deep), `critique`, `final-synthesis`.
- Business framework and earnings-setup instructions are added to the
  final-synthesis prompt.
- Forecast diversity guidance enumerates direction, relative, range, IV,
  earnings, and conditional shapes.

### Predictions

- Allowed subjects = `{symbol}`.
- Web subject profile instruction warns the model not to widen prediction
  subjects.

### Output Artifacts

Standard research artifacts plus instrument-only sidecars: verified market
snapshot, instrument identity, valuation comps, financial lenses, and business
framework.

---

## 5. `crypto` (Single Ticker)

### CLI

```sh
market-bot crypto <symbol> [--deep]
```

### Config

Run key `crypto` &rarr; dedicated crypto instrument profile. Brief defaults match
equity; deep crypto retains a target of 5 predictions.

### Data Collected

- Market snapshot for the crypto ticker (CoinGecko).
- CoinGecko ticker symbol collisions select one snapshot deterministically by
  highest numeric market cap, then provider coin ID, then name.
- News relevance targets = the symbol.
- Extended evidence:
  - On-chain metrics (Glassnode) when API key is present.
  - No SEC filings, no options IV, no earnings.
- No verified market snapshot sidecar.
- No evidence-request loop (`supportsEvidenceRequest: false`).
- Web-gather loop enabled for deep runs (Exa key + budgets); positive budgets
  without an Exa key emit a `search-unavailable` `SourceGap`. A configured
  Firecrawl fallback may serve failed or thin Exa requests.
- Deep crypto runs include the `subject-profile` Source Plan lane for cited Web
  Subject Profile evidence.

### Model Stages

Same as equity, with coverage panels `instrument-evidence-analysis` and
`market-behavior-analysis`.

### Predictions

Allowed subjects = `{symbol}`.

---

## 6. `research` (Thematic Subject)

### CLI

```sh
market-bot research <subject>
```

- Subject is required as a positional phrase.
- Research runs always use the deep profile.

Command shape: `ResearchSubjectCommand` with `jobType: "research"`,
`assetClass: "equity"`, `subject`, and `depth`.

Before execution, `enrichResearchSubjectCommand` in `src/app.ts` resolves the
subject via `resolveResearchSubjectProxy`:

- If a registry match is found, it sets `subjectKey` and optionally
  `predictionProxySymbol`.
- If no match, the command proceeds with an unresolved subject.

### Config

Run key `research-equity` &rarr; `researchEquityProfile`.

Research always runs the deep profile; there is no brief variant. The
`research-equity` profile has no `deep` override, so these are the effective values:

| Param                      | Value                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------- |
| `minimumKeyFindings`       | 5                                                                                                    |
| `minimumScenarios`         | 3                                                                                                    |
| `targetPredictions`        | 3 (or 0 if no proxy)                                                                                 |
| `defaultPredictionHorizon` | 15                                                                                                   |
| `predictionSubjects`       | `[]` (filled with proxy if resolved)                                                                 |
| `focus`                    | subject evidence, proxy evidence, representative instruments, catalysts, scenarios, risks, data gaps |
| `targetKindMix`            | favored `range`, `minNonDirection: 2`                                                                |

`targetPredictions` becomes `0` if the resolved subject has no
`predictionProxy`.

### Subject Registry

The checked-in registry in `src/domain/subject-registry.ts` maps aliases such
as `semis`, `chip stocks`, or `ai infrastructure` to:

- `subjectKey`, `displayName`.
- Representative instruments (ETFs and stocks).
- Optional `predictionProxy` (must be a listed ETF).
- Provenance sources (`kind: "reference"`).

### Data Collected

- Market snapshots for the asset class (`equity`).
- News relevance targets derived from the registry entry:
  - Proxy symbol with `displayName` + aliases as topic name.
  - All non-proxy representative symbols.
- Extended evidence: same equity lanes as an `equity` run, applied only if a
  proxy or instrument identity resolves.
- No evidence-request loop.
- Web-gather loop enabled for thematic research when an Exa key is present and
  budgets are positive; positive budgets without an Exa key emit
  a `search-unavailable` `SourceGap`. A configured Firecrawl fallback may serve
  failed or thin Exa requests. Subject kind = `theme`.

### Registry Provenance

- Report source list is extended with registry provenance sources.
- Evidence payload includes a `registrySubject` block with representative
  instruments and `hasLiveSnapshot` flags.
- Representative instruments without live snapshots become disclosed
  `researchRepresentative:` gaps.

### Predictions

`researchPredictionGate` in `src/research/report-assembly-data-gaps.ts` is the authority:

- If no proxy resolved &rarr; 0 predictions, explicit gap.
- If proxy resolved but no market snapshot for proxy &rarr; 0 predictions, gap.
- Otherwise predictions are filtered to the proxy subject only.

No `allowedSubjects` is set from `runParams` (passed as `undefined` to avoid
a double-drop).

### Model Stages

Same orchestrator pipeline; mandatory `source-discipline` playbook for
`critique`.

### Output Artifacts

Standard research artifacts plus `webSubjectProfile`.

---

## 7. `alpha-search`

### CLI

```sh
market-bot alpha-search --asset equity [--deep] [--universe <file> [--theses 0-8]]
```

- Only `--asset equity` is supported in V1.
- `--universe <file>` switches to universe mode (below); without it the run is unchanged.

### Config

Uses `alphaSearchOptions` from `AppConfig` (env-driven):

- ApeWisdom filter and page limits.
- SEC form types and discovery limit.
- Validation, lead, and candidate limits.
- Price / volume / market-cap eligibility bands.

No synthesis run params; no model predictions.

### Workflow

`runAlphaSearchWorkflow` in `src/alpha-search/workflow.ts` executes:

1. **ApeWisdom discovery** — collect social-momentum candidates.
2. **Social momentum ranking** — rank candidates.
3. **SEC filing discovery** — discover recent filing candidates.
4. **Listed-universe filter** — filter through Nasdaq/Cboe official lists; reject
   ETFs, inactive, test issues, etc.
5. **Yahoo validation** — validate remaining candidates as listed stocks meeting
   price/volume/market-cap bands.
6. **Fundamentals collection** — SEC fundamental metrics for validated leads.
7. Build report with `researchLeads` and `rejectedCandidates`.
8. Persist alpha-search-specific artifacts.

### Stages

Hard-coded trace stages (no LLM pipeline):

- `apewisdom-discovery`
- `social-momentum-ranking`
- `sec-filing-discovery`
- `official-listed-universe-filter`
- `yahoo-validation`
- `sec-fundamentals-collection`
- `alpha-search-report`

### Output

- `jobType: "alpha-search"`, `assetClass: "equity"`.
- No predictions; no calibration side effects.
- Evidence quality is `medium` if valid leads exist and no core gaps, else
  `low`.
- Artifacts: social candidates, SEC discovery candidates, alpha-search
  candidates, listed universe, research leads, SEC fundamentals, rejected
  candidates, candidate profiles, analytics.

### Universe mode

`--universe <file>` (symbols separated by whitespace, commas or newlines; `#` starts a comment;
1-5000 listed symbols) scopes discovery to that list, with a 90 s collection deadline across all
sources (`src/alpha-search/universe.ts`):

1. **SEC form-index scan** — `company_tickers.json` maps universe symbols to CIKs. The quarter's
   `Archives/edgar/daily-index/<yyyy>/QTR<n>/index.json` (and the previous quarter's when it lists
   too few) names the published `form.<yyyymmdd>.idx` files; the newest N are fetched, where N is
   the number of weekdays from yesterday (New York) back `lookbackDays` = 3 calendar days (7 with
   `--deep`). SEC publishes days late and answers 403 for an unpublished file, so the scanned days
   can be older than that window. Their filings are intersected with those CIKs. Event forms:
   8-K, 10-Q, 10-K, 6-K, 20-F, 40-F, S-1, S-3, 424B1-424B8. A missing quarter listing (404, or 403
   for the current quarter, which SEC gives before the directory exists) is skipped; any other failure, a 403/429 or the deadline stops SEC requests and sets `secIncomplete`.
   `secIncomplete` is also set when the listings name no form index, or a listed form index
   fails, including a 404.
2. **ApeWisdom rows** for universe symbols only.
3. **Shortlist** of `min(2 × theses, 16)` (16 with `--theses 0`): SEC candidates by form order then newest filing, then social-only symbols
   by ApeWisdom rank. Others are rejected as `not-shortlisted`.
4. **Lead details**, one lead at a time: SEC submissions (items, primary document) and up to
   8000 characters of sanitized primary-document text for the top event; one Yahoo quote batch;
   Yahoo news per lead through the adapter (no news-seen state; only `https://` links are kept).
5. The report is built from the shortlist with the usual Yahoo listed-stock rules and minimum
   market cap, but no maximum market cap; the listed-universe download and SEC fundamentals are skipped.

`lead-export.json` (`kind: "alpha-search-leads"`, version 1, fixture
`tests/fixtures/export-contract/alpha-search-leads.v1.json`) lists every shortlisted symbol with
a positive Yahoo price as a lead, with no ETF or market-cap filter, and the rest under `rejected`
(`no-price`, `not-shortlisted`). Event IDs are scoped per symbol (`<SYM>:sec:<accession>`,
`<SYM>:social:apewisdom`, `<SYM>:news:<n>`). `coverage.secScanned` equals `secEligible` only when
every index day was read.

**Lead Theses** (`--theses <n>`, default 0; [ADR 0007](./adr/0007-lead-thesis-export.md),
`src/alpha-search/lead-theses.ts`): after collection, the first `n` leads with a citable SEC filing
or press-wire release go to one batched Codex JSON call (read-only sandbox, no tools, 150 s deadline)
with their sanitized evidence fenced as untrusted. Each returned thesis is checked: the three authored
fields pass the research-only matcher one by one, `falsifiedBelow` is below the quoted price,
`watchUntil` is at most 42 days out, cited IDs belong to that symbol and include a `sec-filing` or
`press-release`. Code builds `thesis.sources` from the cited events. A failing lead keeps its facts,
gets no thesis, and is listed in `rejected` with a `thesis-*` code. `thesisStatus`: `skipped`
(`n = 0`), `provider-unsupported` (provider is not `codex`; no call), `no-candidates`, `produced`
(every candidate), `partial`, or `failed` with `thesisFailure` `timeout`/`auth`/`error`.

### Post-Run

`alpha-search` itself only runs the deterministic discovery workflow and run
artifact index update. It does not run the post-research score pass because it
emits no predictions. The separate `score` command later updates alpha
validation summaries, feature attribution, candidate watchlist, and lead cohorts
from persisted alpha-search artifacts.

---

## 8. `forecast-grid`

### CLI

```sh
market-bot forecast-grid --watchlist <name>        # dry run: plan only, spends nothing
market-bot forecast-grid --watchlist <name> --yes  # spends one quick-model call per symbol with an issuable book
```

- The watchlist is read by exact name from the Research Console DB
  (`data/console/console.sqlite`, opened read-only); an unknown, ambiguous, empty or crypto-only
  watchlist throws before any fetch, provider call or write.
- Without `--yes` it prints symbols x Event Grid events x a token estimate and its basis:
  the observed tokens per call (`extras.forecastGrid.tokenEstimate / callCount`) of the newest
  Forecast Grid run under the data dir with the same provider and quick model, else prompt chars / 4
  with a placeholder fact sheet plus a per-call allowance measured on one live codex run. It reads
  past `report.json` files but makes no fetch or provider call, takes no lock, and writes nothing.
- The Research Console cannot queue it (`jobRequestArgv` rejects it), so only an
  explicit CLI `--yes` spends.

### Data and Model Call

Per equity symbol, in sequence: `yahoo-price-history` (issuer + SPY, or the Exchange Profile benchmark) feeds the
Verified Market Snapshot, the deterministic Event Grid and the Forecast Baseline.
When the grid has events and the forecast book is not withheld, one `forecast-grid` stage call on `quickModel` prices
them from a compact fact sheet: last close, 1/5/20/60-session returns, 20-day
realized volatility, that benchmark's 5/20-session returns and, when the newest instrument run
is at most seven days old, its summary and market regime label. No report
synthesis, no Web Gather, no news. Crypto items are declared gaps.

### Output Artifacts

One run dir per job under `data/runs/<run-id>/`, published atomically with
`publishRunArtifacts`: `report.json` (`jobType: "forecast-grid"`, no `symbol`,
Event Grid Predictions with ids suffixed `-<SYMBOL>`, Scoring Policy v3),
`report.md`, `normalized/source-gaps.json`, `raw/snapshots.json`. Only parsed
probabilities persist; model text is never stored. An invalid, missing or
out-of-range probability, a failed call or a non-JSON response is a declared
data gap, never a defaulted probability. The index update runs under
`data/shared-state.lock`; `score`, calibration, the index and history pick the
run up like any other run dir. Paired skill counts an event issued by both a
grid job and an instrument run on the same session once.

---

## 9. Operational Commands

All are handled directly in `src/app.ts`.

### `score`

```sh
market-bot score
```

- Calls `runScorePass(config.dataDir, now, scorePassOptions)`.
- Iterates every run directory, scores unresolved predictions, writes
  `score.json`.
- Builds/writes miss autopsy, alpha validation, candidate profiles, watchlist,
  cohorts, and feature attribution.
- Then calls `buildAndWriteCalibration`.
- Updates the run artifact index.
- Equity close windows (policy v3 and legacy v2) grade only completed sessions: a bar whose
  regular session had not closed at the scoring clock is withheld, and such windows are never
  cached. A withheld in-progress session keeps the score `horizon-not-elapsed` without spending an
  attempt only when it alone explains the unresolved result, and only until the unresolved
  expression's due date plus 10 days; after that it spends attempts and stays in the evidence.

### `score repair`

```sh
market-bot score repair --run <run-id> --prediction <id> [--apply]
```

- Calls `repairScore(config.dataDir, request)` for one explicitly selected score.
- Detection replays the uncertified v2 close windows the score consumed, as stored and with the
  completed-session rule applied at each window's `cachedAt`, using Yahoo schedules recorded in
  the raw cache around the scoring day. Verdicts: `proven-premature` (removing only the bars a
  recorded schedule shows were still trading changes the stored resolution), `suspect` (no schedule proves it closed), `unaffected`,
  `unreproducible`, `not-resolved`, `already-repaired`, and `not-applicable` (non-equity runs).
- The run id must name a directory directly under the runs directory (symlinks resolved), and the
  Prediction id must select exactly one score row.
- Without `--apply` it reads only: no lock, no fetch, no writes.
- `--apply` holds `data/shared-state.lock`, rescores from verified sessions, and writes only when
  the replacement resolves. Only the target row changes: other raw rows and top-level fields are
  kept as written, and the replaced raw row is kept verbatim under `repair.original`.
  `score.json` and `miss-autopsy.json` are written atomically (an empty autopsy list replaces a
  miss that disappeared), then the Run Artifact Index and Calibration are refreshed. Rerunning
  `--apply` on an already-repaired score redoes those derived steps without rescoring, so a
  failure partway through is recovered by rerunning. `report.json` and model inputs are untouched; history rebuilds lazily from the
  changed sidecars.

### `calibration`

```sh
market-bot calibration
```

- Calls `buildAndWriteCalibration(config.dataDir)`.
- Loads resolved prediction pairs from the index (or disk fallback), builds
  Brier/skill calibration by job type, horizon bucket, asset class, and market
  regime.
- Writes `calibration/summary.json` and `calibration/summary.md`.

### `cache prune`

```sh
market-bot cache prune
```

- Calls `pruneCache({ dir, now, rawRetentionDays: 30, closeRetentionDays: 365 })`.

### `provider-health`

```sh
market-bot provider-health
```

- Calls `writeProviderHealthSummary(config.dataDir)`.
- Writes provider health markdown and JSON.

### `index rebuild`

```sh
market-bot index rebuild
```

- Calls `rebuildRunArtifactIndex(config.dataDir, { dbPath? })`.
- Rebuilds the SQLite index of run artifacts and search entries.

### `history rebuild`

```sh
market-bot history rebuild
```

- Calls `rebuildHistoryArtifacts(config.dataDir, now)`.
- Rebuilds instrument timelines and the history search index.

### `history search`

```sh
market-bot history search --query <text> [--symbol] [--asset] [--job-type] [--from] [--to] [--section] [--provider] [--limit]
```

- Rebuilds history artifacts if stale.
- Calls `searchHistoryIndex` with filters.
- Renders search results.

### `history thesis-delta`

```sh
market-bot history thesis-delta <symbol> [--asset equity|crypto] [--since] [--to] [--narrative]
```

- Rebuilds history artifacts if stale.
- If `--narrative` is set, creates a provider and runs a model-based narrative
  delta.
- Calls `buildThesisDelta` and renders it.

---

### `ticker-check`

```sh
market-bot ticker-check --symbols AAPL,MSFT [--days 7]
```

- Up to 50 symbols (normalized upper-case, deduped), `--days` 1-30 (default 7).
- Calls `runTickerCheck` (`src/ticker-check/ticker-check.ts`): SEC ticker map + submissions,
  one Yahoo quote request for earnings dates, ApeWisdom pages (`MARKET_BOT_APEWISDOM_FILTER`,
  brief page limit) with page coverage.
- SEC counts only 10-K, 10-Q, 8-K, 6-K, 20-F and 40-F (10-K/A, 10-Q/A, 8-K/A, S-1/S-3/424B,
  Form 4 and 13D/G are not listed; 20-F/A and 40-F/A are); `empty` means none of these forms in the window.
- ApeWisdom requests get one retry after 1 s on a timeout, 5xx or network error; SEC and Yahoo
  get none. A dead source reads `unavailable`. With the 15 s source timeout a dead ApeWisdom host
  ends by about 47 s: page 1 twice (15 + 1 + 15), page 2 once (15), after which the per-host
  circuit (3 consecutive failures) refuses the rest, plus about 1 s of retry delay.
- Prints the `ticker-check` v1 export to stdout. No lock, model provider, run artifact,
  or news-seen write; only the source cache is written.

## 10. Model Calls and Prompts

### Models

- `quickModel` for all stages except final-synthesis and forecast-disagreement,
  including the `forecast-grid` job's single stage.
- `synthesisModel` for final-synthesis.
- Challenger models for forecast-disagreement.
- Provider selected by `MARKET_BOT_PROVIDER` (`openai`, `openai-compatible`,
  `codex`, or `anthropic`).

### Prompt Construction

`buildStagePrompt` in `src/research/prompts/` (a thin dispatcher over per-stage
prompt modules) builds a JSON prompt containing:

- `instruction`, `stage`, `stageGoal`.
- `depthProfile`.
- `evidence` payload (market snapshots, news, extended evidence, gaps,
  historical context, etc.).
- `priorStages`.
- `requiredShape`.
- For final-synthesis: prediction instructions, kind-mix guidance, allowed
  source IDs, and conditional / earnings / business-framework / web-profile
  instructions.

### Final Synthesis Loop

`synthesizeReportUntilValid` in `src/research/final-synthesis.ts`:

1. Runs final-synthesis.
2. Parses predictions and validates them against known source IDs and allowed
   subjects.
3. Up to 2 reprompts for hard prediction errors.
4. If report assembly throws, retries final-synthesis with validation errors.
5. Once valid, the report ships; a count below `targetPredictions` is disclosed as a
   Prediction Shortfall.
6. Post-synthesis audit runs but is warning-only telemetry.

---

## 11. Post-Research Score Pass

After every synthesis-report research run:

1. `runScorePass` scores all predictions in all run directories.
2. `buildAndWriteCalibration` updates the calibration summary.
3. `updateRunArtifactIndex` writes new run directories to the index and rebuilds
   if stale.

This happens inside `runCli` after `market-overview`, legacy alias,
`equity`, `crypto`, and `research` runs. `alpha-search` skips this score pass
and only writes its own run directory through the index; alpha validation and
candidate-state rollups are produced by a later `score` run.
