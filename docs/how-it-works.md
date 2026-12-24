# How It Works

`market-bot` is a Bun + TypeScript CLI that turns public market data and news into sourced research artifacts. It does not produce trading advice, execution instructions, position sizing, or portfolio actions.

## End-to-end flow

```text
CLI args
  -> config from environment
  -> source collection
  -> deterministic context
  -> historical context from prior run artifacts
  -> market spotlight selection (market-overview only)
  -> deterministic playbook selection
  -> model stages
  -> report validation
  -> artifact writing
  -> score pass + calibration refresh
```

`alpha-search --asset equity [--deep]` uses a separate deterministic discovery path:

```text
CLI args
  -> config from environment
  -> ApeWisdom social-momentum pages
  -> social momentum ranking
  -> SEC current-filing discovery
  -> official listed-universe filtering
  -> Yahoo candidate validation
  -> alpha-search report validation
  -> candidate profile artifact
  -> artifact writing
```

1. `src/cli.ts` passes command-line arguments to `runCli`.
2. `src/app.ts` parses the command, resolves configuration, and dispatches the workflow.
3. Research commands collect sources, build the configured model provider, run the research job, and persist artifacts.
4. `alpha-search` collects ApeWisdom social-momentum candidates, ranks equity candidates, adds SEC current-filing candidates, filters candidates through official listed-symbol metadata, Yahoo-validates eligible rows against the stock-only small-cap screen, and writes Research Leads, deterministic candidate profiles, profile/fundamental coverage counts, and rejected candidates without predictions. SEC Fundamental Evidence remains in `normalized/candidate-profiles.json` / `normalized/sec-fundamentals.json`, not in `researchLeads`; unmapped S-1/F-1/8-K/6-K filings are disclosed as pre-ticker mapping gaps. Oversized raw payloads are compacted in `raw/snapshots.json` to byte count, SHA-256 digest, and structural summary while normalized sidecars remain complete.
5. `score` and `calibration` commands skip research generation and operate on existing run artifacts.
6. `cache prune` removes old cache entries without generating research.
7. Market overview, legacy daily/weekly alias, equity, crypto, and thematic `research` commands also run scoring and calibration as non-blocking side effects before generating the new report. If scoring or calibration fails, the CLI logs the error and continues the research run.

## Commands

Run commands directly with Bun:

```sh
bun run src/cli.ts market-overview --asset equity
bun run src/cli.ts market-overview --asset crypto --horizon 15
bun run src/cli.ts market-overview --asset equity --horizon 5
bun run src/cli.ts market-overview --asset crypto --horizon 15 --deep
bun run src/cli.ts equity AAPL
bun run src/cli.ts crypto BTC
bun run src/cli.ts research AI biotech
bun run src/cli.ts alpha-search --asset equity
bun run src/cli.ts forecast-grid --watchlist core
bun run src/cli.ts score
bun run src/cli.ts calibration
bun run src/cli.ts cache prune
bun run src/cli.ts provider-health
bun run src/cli.ts history rebuild
bun run src/cli.ts history search --query catalyst
bun run src/cli.ts history thesis-delta AAPL --asset equity --since 2026-06-01
```

If installed as a binary, the same verbs are available through `market-bot`:

```sh
market-bot market-overview --asset equity
market-bot market-overview --asset crypto --horizon 15 --deep
market-bot equity AAPL --deep
market-bot crypto BTC --deep
market-bot research AI biotech
market-bot alpha-search --asset equity --deep
market-bot forecast-grid --watchlist core --yes
market-bot score
market-bot score repair --run <run-id> --prediction <id>
market-bot calibration
market-bot cache prune
market-bot provider-health
market-bot history rebuild
market-bot history search --query catalyst
market-bot history thesis-delta AAPL --asset equity --since 2026-06-01 --narrative
```

Command behavior:

| Command                                                            | What it does                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `market-overview --asset equity\|crypto [--horizon days] [prompt]` | Canonical whole-market update for one asset class, with overview-first coverage and optional Market Spotlights from current market evidence. `--horizon` sets the forecast horizon in trading days (default 15); an optional free-text prompt steers spotlight selection and final synthesis. Longer horizons still draw current mover inputs from daily-style source payloads, disclosed as source gaps.                              |
| `daily` / `weekly --asset equity\|crypto`                          | Deprecated aliases that dispatch into `market-overview` with preset horizons (`daily` -> 5 trading days, `weekly` -> 15). Retained for zero-break migration; prefer `market-overview --horizon`.                                                                                                                                                                                                                                       |
| `equity <symbol>` / `crypto <symbol>`                              | Creates a detailed single-instrument research view with same-symbol historical context. The asset class is implied by the command. Symbols are normalized to uppercase and must match the instrument validator.                                                                                                                                                                                                                        |
| `research <subject>`                                               | Creates a deep equity thematic Research View. Subject text is the non-flag words after `research`; `--asset`, `--deep`, and manual proxy flags are not accepted. Registry hits with a listed ETF proxy emit proxy-only forecasts and quote collection. Registry misses, or entries without a single proxy, still produce a report with zero scored predictions and a disclosed proxy gap.                                              |
| `alpha-search --asset equity`                                      | Runs ApeWisdom social discovery plus SEC current-filing discovery, filters candidates through official listed-symbol metadata, validates eligible candidates with Yahoo as listed stocks inside the configured price, volume, and market-cap screen, and emits Research Leads plus rejected candidates with no predictions or scoring/calibration side effects.                                                                        |
| `forecast-grid --watchlist <name> [--yes]`                         | Prices the Event Grid for every equity on a Research Console watchlist with one quick-model call per symbol from a compact fact sheet (none when the book is withheld), and publishes an atomic `forecast-grid` run dir whose Predictions flow into scoring and Calibration. Dry run by default: prints symbols x events x token estimate with no fetch, provider call, lock or write; `--yes` spends. Not queueable from the console. |
| `ticker-check --symbols A,B [--days 1-30]`                         | Prints one `ticker-check` v1 JSON export for up to 50 symbols: SEC filings in the last N days (default 7), the next Yahoo earnings date (exchange-local), and ApeWisdom rank and mentions with page coverage. Each source has a typed status and as-of; outages, stale cache fallbacks and incomplete scans are `unavailable`. No model call, lock, run artifact or news-seen write.                                                   |
| `--deep`                                                           | Uses the deep profile: more findings, scenarios, predictions, and fixed coverage-panel stages, with the synthesis model for the final pass.                                                                                                                                                                                                                                                                                            |
| `score`                                                            | Resolves due predictions in previous runs and writes `score.json` files.                                                                                                                                                                                                                                                                                                                                                               |
| `score repair --run <run-id> --prediction <id> [--apply]`          | Audits one resolved score against the completed-session rule. Dry run by default (reads only, takes no lock); `--apply` rescores a proven-premature or suspect score from verified sessions, keeps the original under `repair`, and refreshes miss autopsies, the Run Artifact Index, and Calibration.                                                                                                                                 |
| `calibration`                                                      | Rebuilds aggregate calibration outputs from existing resolved scores and prints a reliability dashboard to stdout (Brier skill, reliability bins, per-kind and per-horizon slices; small-sample warning below 5 resolved predictions).                                                                                                                                                                                                 |
| `cache prune`                                                      | Removes raw cache day directories older than 30 days and scorer close-cache files older than 365 days; leaves `accession/` SEC documents alone.                                                                                                                                                                                                                                                                                        |
| `provider-health`                                                  | Reads persisted run artifacts and writes provider-health contract v2 to `data/provider-health/summary.json` plus `summary.md`, including a `pass`/`warn`/`fail` validation verdict, required coverage checklist, Run Artifact Index status, and provider gap classifications by route.                                                                                                                                                 |
| `index rebuild`                                                    | Bootstraps or fully rebuilds the derived SQLite Run Artifact Index (`data/index.sqlite` by default) from on-disk run artifacts.                                                                                                                                                                                                                                                                                                        |
| `history rebuild`                                                  | Rebuilds derived Historical Research Context indexes and per-Instrument timelines under `data/history/` from existing run artifacts.                                                                                                                                                                                                                                                                                                   |
| `history search --query <text>`                                    | Searches prior reports, Sources, Predictions, Research Thesis components, open questions, fundamentals, and validation artifacts with optional filters. Uses the SQLite index when fresh; otherwise falls back to `data/history/index.json`.                                                                                                                                                                                           |
| `history thesis-delta <symbol>`                                    | Compares two historical Research Thesis states for an Instrument. By default it renders a deterministic delta; `--narrative` adds and persists a model-written research-only narrative.                                                                                                                                                                                                                                                |

The shared run taxonomy includes `research` for equity subject research artifacts. It is parsed by the public CLI and Research Console as `research <subject>` and always uses the deep profile; it is also used by report validation, history/search filters, calibration/index rows, and subject identity helpers.

Provider-health v2 expects coverage for short- and medium-horizon equity/crypto market overviews, equity and crypto runs, a deep equity run, and at least one international equity smoke run. Legacy daily/weekly artifacts count during migration because they map into market-overview horizon buckets. Blocking gaps include missing required run shapes, missing usable news for a validation lane, FRED baseline gaps, Yahoo primary equity market-data/auth failures, CoinGecko primary crypto market-data failures, missing due scoring passes, and unsupported/unreadable Run Artifact Index schemas. Expected gaps produce a `warn` verdict; this includes Massive supplemental failures, Tradier/Glassnode account limits, individual MarketAux/Finnhub news gaps when another usable news source exists, and US-centric unsupported coverage for international equities. Informational gaps are disclosed without changing a `pass` verdict. Missing history on first-run paths is a soft Historical Context Gap, not a provider-health failure.

## Setup and development commands

```sh
bun install
bunx lefthook install
bun run test
bun run typecheck
bun run lint
bun run fmt
bun run fmt:check
bun run knip
bun run audit
bun run check
```

`bun run check` is the local definition of done: format, lint, format check, TypeScript/Svelte checks, app build, and tests.

## Research Console App

The local Research Console App browses existing artifacts without changing the research-only
boundary. Build the Svelte client, then start the localhost Bun server:

```sh
bun run app
```

The server binds to `127.0.0.1` and reads `MARKET_BOT_DATA_DIR` / `data/runs`.
Use `bun run app:dev` for the API plus Vite dev server.
The Jobs view queues allowlisted CLI verbs one at a time and shows basic status plus captured output.
The Search view queries the Run Artifact Index when fresh (substring match on report text, same semantics as the disk fallback) and filters by symbol, asset class, job type, and date range. Run detail still loads `report.json`, `score.json`, and other payloads from disk.

Run Notes are plain-text editors on equity instrument screens and run workspace headers. Save
explicitly before navigating away; saving empty text deletes the note. Each note is limited to
10,000 characters and stored only in `data/console/console.sqlite`, outside Run Chat context,
prompts, exports, and history search. Note storage errors appear inside the editor while the rest
of the page remains usable.

## Configuration

Configuration is read in `src/config.ts` from environment variables. Live model calls require the key for the selected provider, unless using the `codex` subscription provider.

Useful knobs:

| Variable                                                                                  | Purpose                                                                                                            |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `MARKET_BOT_PROVIDER`                                                                     | `openai`, `openai-compatible`, `codex`, or `anthropic`.                                                            |
| `MARKET_BOT_BASE_URL`                                                                     | Required for `openai-compatible`.                                                                                  |
| `MARKET_BOT_QUICK_MODEL`                                                                  | Model for specialist, coverage-panel, and critique stages.                                                         |
| `MARKET_BOT_SYNTHESIS_MODEL`                                                              | Model for final synthesis and `--deep` output.                                                                     |
| `MARKET_BOT_QUICK_REASONING_EFFORT` / `MARKET_BOT_SYNTHESIS_REASONING_EFFORT`             | Optional reasoning effort for non-Codex quick/synthesis model calls.                                               |
| `MARKET_BOT_CODEX_QUICK_REASONING_EFFORT` / `MARKET_BOT_CODEX_SYNTHESIS_REASONING_EFFORT` | Optional independent reasoning effort for Codex quick/synthesis model calls.                                       |
| `MARKET_BOT_DATA_DIR`                                                                     | Run artifact directory, default `data/runs`.                                                                       |
| `MARKET_BOT_INDEX_DB_PATH`                                                                | Derived SQLite Run Artifact Index path; defaults to `data/index.sqlite` when `MARKET_BOT_DATA_DIR` is `data/runs`. |
| `MARKET_BOT_INDEX_DISABLE`                                                                | Set `1` or `true` to force disk-scan fallbacks for index-backed reads and skip write-through.                      |
| `MARKET_BOT_CACHE_DIR`                                                                    | Raw source cache directory, default `cache/` in the data root (`data/cache` for `data/runs`).                      |
| `MARKET_BOT_CACHE_DISABLE`                                                                | Set `1` or `true` to bypass cache.                                                                                 |
| `MARKET_BOT_CACHE_FALLBACK_DAYS`                                                          | Stale cache fallback window after an over-budget or missing live refetch fails.                                    |
| `MARKET_BOT_MARKET_SPOTLIGHT_BRIEF_LIMIT` / `MARKET_BOT_MARKET_SPOTLIGHT_DEEP_LIMIT`      | Caps AI-selected Market Spotlights for market-overview runs.                                                       |
| `MARKET_BOT_MARKET_SPOTLIGHT_CANDIDATE_LIMIT`                                             | Top-ranked mover candidates fed to the spotlight selector (`0` = all).                                             |
| `MARKET_BOT_HISTORY_TICKER_RECENT_LIMIT` / `MARKET_BOT_HISTORY_MARKET_RECENT_LIMIT`       | Caps recent prior run artifacts used as Historical Research Context.                                               |
| `MARKET_BOT_HISTORY_RECENT_DAYS` / `MARKET_BOT_HISTORY_ANCHOR_MONTHS`                     | Controls recent and older anchor history selection.                                                                |
| `MARKET_BOT_HISTORY_MISS_CORRECTION_LIMIT`                                                | Preserves recent resolved-miss runs against same-day rerun eviction (`0` = off).                                   |
| `MARKET_BOT_MARKETAUX_API_TOKEN`                                                          | Enables MarketAux news.                                                                                            |
| `MARKET_BOT_FINNHUB_API_TOKEN`                                                            | Enables Finnhub news.                                                                                              |
| `MARKET_BOT_MASSIVE_API_KEY` / `MARKET_BOT_POLYGON_API_KEY`                               | Enables supplemental Massive equity snapshots and news. `MARKET_BOT_POLYGON_API_KEY` is a legacy alias.            |

See [configuration.md](./configuration.md) for the full table.

## Source collection

Source collection lives in `src/sources/collector.ts`.

The collector fetches market data and news in parallel:

| Asset class | Market data                                                                                                                                                                                                                                                 | News                                                                                                         |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `equity`    | Yahoo Finance predefined `day_gainers`, `day_losers`, and `most_actives` screeners (deduped by symbol) for market overviews; Yahoo quote endpoint for regime proxies and instrument runs. Optional Massive snapshots supplement the Yahoo-selected symbols. | MarketAux, Finnhub company news for instrument runs, Yahoo Finance search, and optional Massive equity news. |
| `crypto`    | CoinGecko markets endpoint. Market overviews request enough rows to rank movers; instrument runs fetch a larger universe and filter by symbol.                                                                                                              | MarketAux, Finnhub crypto market news, and Yahoo Finance search.                                             |

Equity regime context uses `SPY`, `QQQ`, `IWM`, `DIA`, `^VIX`, and `^VIX3M`. Crypto regime context uses major proxies such as `BTC` and `ETH`.

Market overview runs collect Market Context from FRED when `MARKET_BOT_FRED_API_KEY` is set. Market Context is market-level evidence, not instrument Extended Evidence. It is sent to model prompts, saved in `report.json` extras, persisted as `normalized/market-context.json`, and included in `report.sources` so findings and macro predictions can cite it. Missing FRED credentials or fetch failures are disclosed as `SourceGap`s and do not abort research, but provider-health v2 treats them as validation failures because FRED is baseline-required.

Massive, formerly Polygon.io, is a Supplemental Source Provider. `MARKET_BOT_MASSIVE_API_KEY` enables requests to `api.massive.com` for equity news and stock snapshots; `MARKET_BOT_POLYGON_API_KEY` is accepted as a legacy alias. Missing keys silently disable Massive. When the key is set and a Massive request fails, the failure is recorded as a `SourceGap` with `evidenceQualityImpact: "no-cap"`. Massive is equity-only in this version: it does not run for crypto, does not replace Yahoo, does not affect mover ranking or market regime, and does not create scoring Observations. Supplemental snapshots are saved as `normalized/supplemental-market-snapshots.json`, included in prompt evidence, and attached as citeable report Sources.

Instrument runs also collect Extended Evidence:

| Asset class | Extended Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `equity`    | SEC/EDGAR recent filings and Fundamental Evidence from company facts, Finnhub earnings/dividends/splits, FRED macro observations, Tradier options IV, deterministic Financial Lens Evidence (SEC/Yahoo metrics grouped into neutral Quality/Growth/Financial Strength/Value/Momentum lenses, each with an evidence posture and no composite score), and Valuation Evidence when market cap and SEC fundamentals are both available. Deep equity runs also collect deterministic peer comps when a checked-in Peer Universe resolves, plus an event-anchored Earnings Setup when a Finnhub earnings record falls within 30 calendar days. |
| `crypto`    | FRED macro observations and Glassnode on-chain metrics.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

Extended Evidence is not collected for market overview runs. Missing optional provider credentials are reported as `SourceGap`s instead of failing the run.
SEC/EDGAR, Tradier IV, Finnhub company/event endpoints, and Massive stock snapshots and news are US-centric. For a non-US listing — detected by quote currency, exchange name, or Yahoo symbol suffix (`.L`, `.TO`, `.PA`, `.DE`, `.HK`, ...) via `src/sources/instrument-capability.ts` — those provider packets are short-circuited before any network call and each emits a single `unsupported-coverage` `SourceGap` (classified under the `unsupportedCoverage` analytics class). Classification is conservative: an instrument that cannot be definitively classified still attempts the fetch, so coverage is never suppressed on a weak signal.

Before the parallel collection batch (which holds the first model call), the Identity Gate (`src/sources/identity-gate.ts`) resolves the listing from the Yahoo quote or one exact Yahoo search match, re-collecting under the resolved code, or stops the run with candidates. A non-SEC listing (`.KL`, `.JK`, `.BK`, `.TWO` and the other non-US suffixes) runs Web Gather at every depth, stops without `MARKET_BOT_EXA_API_KEY` or with `MARKET_BOT_WEB_GATHER_DISABLE`, carries `report.coverageLabel` "non-SEC issuer: web and issuer sources", and issues no Observable Predictions without verified closes. Exchanges with an Exchange Profile (`src/domain/exchange-profile.ts`; Bursa → `^KLSE`) read that benchmark for market regime, the Event Grid relative event, the final-synthesis relative benchmark, and Price Performance, and collect no SPY or QQQ history; others keep US proxies with an `exchange-profile` gap. See [ADR 0006](./adr/0006-non-sec-issuer-coverage.md).
SEC/EDGAR Fundamental Evidence uses curated operating basics and comparable prior-year deltas when SEC company facts expose matching periods; missing facts or non-comparable deltas are disclosed as `SourceGap`s.
Valuation peer comps run only for `equity --deep`. The resolver uses checked-in ticker peer mappings first, then Research Subject Registry listed-stock representatives. Peer quotes must come from the current run, SEC revenue period ends must be within 180 calendar days of the run timestamp, target and peer EV/revenue both use reconciled SEC TTM revenue (a peer without it is excluded with that reason, never annualized from a partial period), and at least three usable core/secondary peers are required for a median/IQR read-through. Unsupported, stale, or incomplete peer coverage is disclosed as `SourceGap`s and the valuation item is labeled `screening-only` or `not-supportable` instead of inventing peers.

Fetch behavior:

- All requests use `MARKET_BOT_SOURCE_TIMEOUT_MS`.
- Transient failures retry with backoff.
- Live fetches use a per-process, per-host limiter with one in-flight request and a 1000 ms minimum delay between starts.
- Repeated transient failures, provider usage-limit responses, and rate-limit responses open a circuit temporarily; open circuits emit `SourceGap`s.
- Failed sources become `SourceGap` entries instead of crashing the whole research run.
- `withCache` stores raw JSON/text by UTC date and a v3 canonical request hash that includes the adapter, method, supported string body hash, strips credential-only query params, and keeps request-shaping params.
- Same-day equivalent provider requests can reuse cache across market overview, legacy daily/weekly alias, equity, crypto, and evidence-request runs only while inside adapter freshness budgets (accession-addressed SEC filing documents are reused across days for 30 days); broader/narrower provider payloads are not derived from each other.
- If a cached entry is over budget, the collector refetches. If the live request fails and a recent cached entry exists, the cached payload is retained only in raw audit snapshots, normalized evidence receives an empty payload, and a stale-source gap is recorded.
- Cached metadata and JSON/text payload shape are validated before replay; invalid entries become source gaps.
- Missing MarketAux or Finnhub tokens are reported as `no-cap` `SourceGap`s. Yahoo news still runs.
- Missing Massive keys are silent because Massive is supplemental-only; configured Massive failures are reported as `SourceGap`s with no evidence-quality cap.
- Finnhub news is capped after normalization because the used Finnhub news endpoints do not expose a count-limit parameter.
- Instrument news ranks sources whose title or `source.symbol` mentions the ticker ahead of summary/snippet-only mentions, and both ahead of generic market stories, before provider round-robin selection. News is also checked against a persistent seen-news index at `data/news-seen.json` by default, or `MARKET_BOT_NEWS_SEEN_PATH` when set. Exact canonical-URL repeats are suppressed only within the same research lane for 30 days by default. The index is updated after report artifacts are written, so failed runs do not hide future news. If every news item is a repeat, one repeat fallback is kept and disclosed as a `SourceGap`. Instrument lanes additionally guarantee the relevance floor through the seen-filter: a source counts toward that floor only when the subject appears in its title or `source.symbol`, summary/snippet-only matches stay selectable but do not satisfy it, and qualifying repeats removed by the filter are re-added and selected up to the floor, disclosed with a `repeat-fallback` `SourceGap`.

## Historical context and Market Spotlights

Historical Research Context reads prior run artifacts from `MARKET_BOT_DATA_DIR` only. It does not read raw source cache files under `data/cache`. The reader loads matching `report.json` files, optional `score.json`, and selected normalized market snapshots. Recent history uses the configured lookback window; anchor history picks the closest matching run at or before configured month offsets.

The prompt receives compact history: prior summaries, findings, risks, catalysts, confidence, data gaps, scores of resolved prior predictions (pending ones are counted, not listed), key extras, and selected numeric snapshots. History can inform forecast wording and probability calibration, but prediction counts, subjects, and horizons remain governed by run config.

Each selected prior run carries structured selection reasons: recency reasons (`recent`, `anchor-Nm`) plus topical relevance reasons (`same-symbol`, `spotlight-symbol`, `same-horizon`, `cross-horizon`). Up to `MARKET_BOT_HISTORY_MISS_CORRECTION_LIMIT` recent resolved-miss runs are also kept with a `miss-correction` reason when same-day reruns would otherwise evict them from the recency window. The context's audit block records how many runs each reason selected, how many carry a resolved miss (`resolvedMissRunCount`), how many were preserved by the miss-correction lane (`missCorrectionSelectedCount`), and the total disclosed gap count, so `trace.json` shows why each prior run was pulled in without re-deriving it.

Resolved prior **misses** are surfaced as explicit error-correction signal in the prompt — the model is asked to diagnose why a prior view was wrong before restating a similar one. The scoped blocks stay separate: instrument runs get an instrument-scoped block on the command's own symbol; market overview runs get a market-scoped block on their configured index/macro/crypto forecast subjects, drawn only from prior same-horizon, same-asset market overviews; `research` runs can get a thematic block when prior research artifacts match the same subject key or prediction proxy. Hits are never itemized here — they inform the run only through aggregate calibration.

Historical Research Context also has user-facing derived views. `history rebuild` scans existing run artifacts and writes `data/history/index.json` plus per-Instrument timelines under `data/history/instruments/`. These derived files keep `data/runs/<run-id>/` as the source of truth, use `assetClass:symbol` as the compatibility key, preserve any Instrument Identity metadata that prior Sources exposed, and record mutable sidecar fingerprints so in-place score/autopsy/alpha validation changes trigger rebuilds. History commands are artifact-only: they do not fetch fresh market data, news, fundamentals, or Observations.

The Run Artifact Index is a separate derived SQLite file (`data/index.sqlite` by default). Run `index rebuild` once to bootstrap it; research jobs, `alpha-search`, and `score` then write through affected runs when mutable sidecars change. Index reads check run-directory set equality and mutable sidecar mtimes. A **stale** index (present and schema-matched but drifted) self-heals: the next research, `score`, or `alpha-search` run detects the drift and triggers a full rebuild as a non-fatal side effect, so subsequent runs and the console return to index-backed reads without operator intervention. **Missing or unsupported-schema** indexes warn on `stderr` and fall back to disk scans until `index rebuild` is run. Provider-health includes the index status and fails on unsupported schemas until `bun run src/cli.ts index rebuild` is run. Console list/search, `history search`, and calibration resolved-pair loading use the SQLite path when fresh ([ADR 0002](./adr/0002-platform-and-persistence.md)).

Markdown reports list cited Sources first and replace uncited normalized Sources with a compact provider/kind inventory line. `report.json` and console artifact views keep the full source array for audit and inspection.

The history JSON index and SQLite index both support local structured text search over report sections, Sources, Predictions, open questions, Fundamental Evidence, and validation artifacts. Thesis deltas compare Research Thesis components between two historical runs for the same Instrument: summary, findings, bull/bear cases, risks, catalysts, data gaps, open questions, observable Predictions, score state, fundamentals, and validation. Each timeline entry is tagged `instrument` or `market-update` scope: an `instrument`-scoped entry comes from a run whose subject is that symbol (a instrument run), while a `market-update`-scoped entry only references the symbol from a broader market overview or legacy daily/weekly report. `history thesis-delta` compares `instrument`-scoped entries only, so a whole-market narrative is never compared as if it were a single Instrument's Research Thesis. When `--narrative` is passed, the model summarizes the deterministic delta and the output is persisted with the input delta and model metadata under `data/history/deltas/`; a narrative that contains trade-action language is rejected before any file is written.

Instrument jobs include recent same-symbol instrument runs plus same-asset market overview history, including readable legacy daily/weekly artifacts. Deep-equity acquisition is recipe-driven and deterministic; historical context does not direct provider requests.

Market overview jobs include same-asset market overview history, with same-horizon runs prioritized. Market Spotlight candidates are built only from the current collected market snapshot universe and may be enriched with mover features, benchmark context, history availability, and alpha-search watchlist annotations. Alpha-search and history can enrich a candidate, but cannot create one without current market evidence. `MARKET_BOT_MARKET_SPOTLIGHT_CANDIDATE_LIMIT` caps the ranked mover list passed to the selector before the model runs (`0` passes every candidate).

The `spotlight-selection` quick-model stage runs before Domain Playbooks when a market overview has candidates and a nonzero spotlight cap. It may select zero candidates. Unknown symbols, duplicates, cap overflow, malformed JSON, and unknown source IDs are rejected into `trace.json`; the run continues with valid selections or no spotlights.

Final synthesis may render or refine selected spotlight rationale, but report assembly preserves the validated selected symbol set and source IDs. Final synthesis is asked for spotlights only when a market overview has a non-empty selection; assembly drops any it returns otherwise, so equity, crypto, and research reports carry none.

Spotlights do not spawn instrument jobs, fetch extra evidence, use provider-native tools, or auto-upgrade to `--deep`. Weekly reports may compare current artifacts to prior run artifacts, but those deltas are run-to-run comparisons, not true trailing 5-session or 7-day mover data.

## Normalization and adapters

The source registry in `src/sources/registry.ts` maps asset classes to adapters:

- `src/sources/yahoo.ts` normalizes Yahoo quote payloads; `src/sources/yahoo-chart.ts` fetches chart windows and equity closes for scoring.
- `src/sources/coingecko.ts` normalizes CoinGecko market payloads and fetches crypto closes for scoring.
- `src/sources/yahoo-news.ts` normalizes news search results into report sources.
- `src/sources/marketaux-news.ts`, `src/sources/finnhub-news.ts`, and `src/sources/multi-news.ts` collect multi-provider news, dedupe by canonical URL and by normalized title when the title carries enough signal, merge duplicates while preserving the first canonical URL and provider aliases, and suppress recently seen repeats.
- `src/sources/massive.ts` normalizes Massive stock snapshots and equity news from `api.massive.com`. Massive was formerly Polygon.io.
- `src/sources/market-context.ts` collects FRED macro Market Context for market overview runs.
- `src/sources/extended-evidence.ts` composes instrument-only Extended Evidence from separate provider files under `src/sources/extended-evidence/` for SEC/EDGAR, Finnhub events, FRED, Tradier IV, Glassnode, and deterministic Valuation Evidence from market cap plus SEC fundamentals and, for deep equity runs, deterministic peer comps.
- `src/sources/providers.ts` lists Source Provider modules and their optional capabilities.
- `src/sources/fred.ts` and `src/sources/tradier.ts` support macro and IV scoring inputs.

Adapters convert external API payloads into internal `MarketSnapshot`, `Source`, and close-price records. Callers work with normalized shapes and source gaps, not raw provider-specific payloads.

New Source Provider work should follow the [Source Provider Contract](./source-provider-contract.md).

## Movers

Mover ranking lives in `src/movers/ranking.ts`.

The ranker:

- drops snapshots with invalid price, invalid percent change, or volume below `10_000`;
- computes a baseline score as `abs(changePercent24h) * log10(volume)`;
- adds Benchmark-Relative Mover Context for market overview equity movers when Yahoo benchmark quotes are available. The context compares each Yahoo-selected mover against a sector ETF, or `SPY` when sector metadata is unavailable, and is citeable evidence rather than a ranking input;
- adds neutral-if-missing Mover Feature boosts for unusual volume and opening gap size when the source payload includes usable fields;
- caps unusual-volume boost at `0.25` and gap boost at `0.20`, then scores as `baseScore * (1 + unusualVolumeBoost + gapBoost)`;
- sorts by score descending, then symbol ascending;
- assigns 1-based ranks after slicing to the configured limit;
- stamps each mover snapshot with the asset-class market-data provider (`yahoo` or `coingecko`) for analytics and source inventory;
- includes the score components and short deterministic reasons in the model evidence payload.

Longer-horizon market overviews currently reuse the same underlying mover inputs as short-horizon reports. The report records that limitation in `dataGaps`.

## Market regime

The deterministic regime summary lives in `src/research/regime.ts`.

For equities, the classifier aggregates three deterministic drivers across the `SPY`, `QQQ`, `IWM`, and `DIA` proxies: same-day **breadth** (advancers vs decliners), **trend** (each proxy's price vs its own 50-day average), and **VIX term structure** (`^VIX` vs `^VIX3M`, where front-month backwardation is a risk-off stress signal). Each driver casts a `risk-on` / `risk-off` / `neutral` vote and the majority wins; an elevated `^VIX` (at or above the threshold) still forces `risk-off` as an override. When no driver has inputs the label falls back to `insufficient-data` rather than defaulting to `risk-on`. For crypto, it checks breadth across major crypto proxies. FRED Market Context can add macro drivers and source IDs, but it does not change the deterministic `risk-on` / `risk-off` / `mixed` label. The output includes:

- `label`: `risk-on`, `risk-off`, `mixed`, or `insufficient-data`;
- `proxyCount`;
- human-readable drivers;
- source IDs used for the regime view.

This regime summary is sent to the model as context and stored in report extras.

## Research generation

Research orchestration lives in `src/research/orchestrator.ts`.

Each research run builds a depth profile:

| Mode    | Effect                                                                                |
| ------- | ------------------------------------------------------------------------------------- |
| `brief` | Concise report with fewer minimum findings and scenarios; targets vary by run type.   |
| `deep`  | Fuller report with higher minimum counts and broader focus; targets vary by run type. |

Before the shared analysis stages:

- Market overview runs may run `spotlight-selection` after current source collection and historical context.
- Eligible deep equity runs merge deterministic SEC and Tradier packet output before model analysis.

Brief runs use these shared model stages:

1. `specialist-analysis`: extracts sourced thesis points, catalysts, risks, and gaps.
2. `critique`: challenges the specialist output using only supplied evidence.
3. `final-synthesis`: emits the final JSON report and predictions.

Deep runs keep `specialist-analysis` as the anchor, then run two fixed coverage-panel stages before critique:

- Market overviews: `regime-context-analysis` and `mover-theme-analysis`.
- Instruments: `instrument-evidence-analysis` and `market-behavior-analysis`.

Each coverage-panel stage receives the specialist output as prior context. `critique` receives the specialist plus both role outputs, and `final-synthesis` receives all analyses plus critique. The panel broadens coverage without adding report schema fields.

Domain Playbooks live under `prompts/playbooks/` and are registered in `prompts/playbooks/registry.json`. After source collection, historical context, any Market Spotlight selection, and any deterministic deep-equity packet merge, every eligible candidate is selected for each planned stage plus existing mandatory discipline and subject selections. Selection is deterministic, deduplicates stage/playbook pairs, and has no stage/run selection caps. Registry and markdown validation remain. Loaded playbooks enter downstream prompt JSON as `domainPlaybooks`; `trace.domainPlaybooks` records the injected IDs and a deterministic rationale. Selection makes no model call.

The prompts require JSON-only output and supplied source IDs only. The final synthesis prompt also requires observable prediction expressions.

The prediction count is a soft target, not a hard floor ([ADR 0003](./adr/0003-forecasts-scoring-and-calibration.md)). The orchestrator reprompts final synthesis only to fix genuine validation errors or redundant predictions; it never reprompts merely to reach the target. A clean below-target result ships as-is and records structured `predictionShortfall` counts after the earnings and research-subject gates rather than padding with coin-flip (≈0.5) predictions. Reader surfaces derive canonical disclosure text from those counts; new reports do not store the machine protocol in `dataGaps`. Report assembly also rejects adjacent same-subject direction forecasts whose horizons are fewer than two trading days apart.

## Predictions

Predictions are observable forecasts, not recommendations. Validation lives mainly in `src/forecast/observable.ts` and `src/report/schema.ts`.

Supported `measurableAs` forms:

```text
close(SUBJECT, +N) > close(SUBJECT, 0)
close(A, +N)/close(A, 0) > close(B, +N)/close(B, 0)
max(close(SUBJECT), 0..+N) > T
close(SUBJECT, +N) outside [Lo, Hi]
fred(SERIES, +N) > fred(SERIES, 0)
iv(SUBJECT, +N) > T
earningsReturn(SUBJECT, DATE, +N) > 0
abs(earningsReturn(SUBJECT, DATE, +N)) > T
if (<existing expression>) then (<existing expression>)
```

The two `earningsReturn` forms (`earnings-direction` and `earnings-move`) are event-anchored: `+N` counts trading days after the named earnings `DATE`, not days from `generatedAt`, and they resolve against the post-event return ([ADR 0003](./adr/0003-forecasts-scoring-and-calibration.md)). They are emitted only from the deep-equity Earnings Setup.

Prediction validation checks:

- required fields are present;
- `kind`, `subject`, and `horizonTradingDays` match the parsed expression;
- horizon is an integer from 1 to 20 trading days;
- probability is between 0 and 1 and means `P(measurableAs is TRUE)`;
- for Conditional Predictions, probability means `P(consequent | antecedent)`, the antecedent horizon must be earlier than the consequent horizon, and condition-unmet scores are voided/excluded from Brier and reliability bins;
- source IDs exist in the report source list;
- direction forecasts on the same subject are at least two trading days apart.

Accepted predictions are canonicalized so the stored `measurableAs` matches the parser output. The stored public `claim` remains present for compatibility, but it is generated from the parsed `measurableAs`; model-authored claim text is ignored ([ADR 0003](./adr/0003-forecasts-scoring-and-calibration.md)). Legacy artifact display and indexes render from `measurableAs` when parseable and fall back to the stored `claim` otherwise.

Equity instrument runs also issue a fixed Event Grid (±1σ range outside-events at +1/+5/+20 and relative vs SPY, or the Exchange Profile benchmark, at +5). A non-US listing without an Exchange Profile (by symbol suffix or resolved identity) gets no range events, declared as an `event-grid:` gap, because scoring has no session count for it and no range baseline could be stamped; its grid bands are not offered as anchors either. On a profiled listing the sessions before the scoring anchor are 0 on the run date, 1 across a weekend, and unknown with a weekday between. The prompt lists each grid id with its `measurableAs`, names each range row as its ±1σ band around the dated reference close, and states its Gaussian outside-band base rate for the sessions scoring actually spans (a premarket or weekend run adds one, so +1 is about 0.48, not 0.32) as a reference, not a default, assuming complete US exchange sessions, or the profiled exchange's (omitted when the session count is unknown, the latest session is unverified or volatility is zero); synthesis returns `eventGrid: [{ id, probability }]` in the same response. Priced events become `origin: "grid"` Predictions. A model prediction identical to a grid event (same id or `measurableAs` claim key) is folded into it and issued as grid, priced by the `eventGrid` row when valid, else by the prediction; the prompt therefore offers only the non-grid ±1σ band (+10) as a range anchor, stated with the same session-true base rate (0.32 when the session count is unknown). Unpriced ones, any id returned in more than one `eventGrid` row (not issued even when a prediction restates it, with its own gap), and any event with a leg whose close sources were not collected (a relative event needs both the issuer's and its benchmark's price history: SPY, or the Exchange Profile benchmark), are not issued and appear as an `event-grid:` data gap. Every range, direction and relative Prediction also gets a Forecast Baseline (`baselineProbability`, `baselineVersion`, `infoCutoff`) or a `forecast-baseline:` data gap (which keeps `infoCutoff` unless no close was collected); split-adjusted history is collected for the issuer plus SPY and QQQ, or only the Exchange Profile benchmark on a profiled listing, so a relative Prediction against another benchmark, or a failed benchmark fetch, gets that gap; a range baseline scales volatility over the sessions scoring spans after `infoCutoff` (`ewma-0.94-w60-v2`), and is omitted with that gap when the count is unknown. These, and the `earnings-forecasts:` gap for earnings-return predictions suppressed on an unconfirmed event date, are diagnostic Source Gaps with capability `forecast-book`: listed in Source Gap telemetry, rendered under Diagnostic Data Gaps, and kept out of Provider Health routes because no external provider produced them. The Forecast Grid Job tags its watchlist-skip, stale fact-sheet and missing-benchmark-returns `forecast-grid` gaps the same way; its model-call and malformed-response gaps stay on the `forecast-grid` Provider Health route. Grid events are scored like other Predictions but excluded from the prediction target and shortfall.

## Report validation and rendering

`src/report/schema.ts` is the report contract. It enforces:

- `notFinancialAdvice: true`;
- `confidence` as `high`, `medium`, or `low`;
- source IDs on major findings, scenarios, bull case, bear case, risks, and catalysts;
- no trade-action language in report narrative.

Trade-action validation is context-aware: it rejects security-directed calls and portfolio or execution instructions while allowing the same verbs in neutral business descriptions, such as a company selling products or holding cash. Rejections include the matched phrase in the error message.

`src/report/markdown.ts` renders the validated report into a readable `report.md` with summary, findings, cases, risks, catalysts, scenarios, predictions, data gaps, and sources.

Equity reports render deterministic Metric Sections (the Business Framework sections, the Financial Lens lenses, then Capital Return, then Operating Ratios, then Price Performance; Valuation Workbench observations use the dedicated historical table) from `report.extras.metricSections` in the appendix: each metric shows its formatted value, its period ("FY ending" or "N-month period ending"), basis and citations, or "not available" with its reason. The renderer never recomputes a value; source IDs on every metric are validated against `report.sources`. Cited narrative prose uses metric references (`<<metric:<section>.<id>>>`, or `|period` before the closing `>>` to append the period label): assembly attaches the metric citations, validates authored research-only wording, and then substitutes the shared formatted value. A reference-only `market-session` section from the Verified Market Snapshot makes the session close, prior close, session change and indicators referenceable too. Unknown or unavailable references, unsupported formats and any other `<<`/`>>` residue (a nested or unclosed token, or an unprefixed one that is not an exact catalog id) reject the draft for repair, with each invalid claim token named in one error; only an unprefixed token that is exactly a catalog section and metric id, in a cited claim, is prefixed in code and validated like any reference; the summary stays qualitative. Capital Return, Operating Ratios and Price Performance now join migrated sections in the model-visible metric catalog; Web Gather and Web Subject Profile receive no catalog.

Valuation Workbench P/E, P/S, EV/revenue and P/FCF proxy use the metric engine and persist its statuses and input lineage. P/FCF declares the first verified close within seven days on or after public availability, plus any dated quote-to-reporting FX conversion. It reads raw inputs directly. Unresolved observations each add one Source Gap (material for unknown inputs, diagnostic for economic inapplicability or independently never-filed concepts); absent statements or periods add a missing workbench section. These gaps reach the model through the existing Source Gap payload; the historical metric values reach the metric reference catalog.

Price Performance shows cumulative 1-, 3-, and 5-year issuer returns beside "SPY (S&P 500 proxy)", or the Exchange Profile benchmark on a profiled listing (Bursa: "FTSE Bursa Malaysia KLCI (^KLSE)"), in the appendix and Console Advanced tiles; the existing daily-change price card and sparkline stay in place. Yahoo price history supplies issuer completed sessions for issuer returns and common completed sessions for benchmark comparison rows, with anniversary dates within ±7 days and an end no older than seven days. Both histories are split-adjusted using the scoring parser and requested Yahoo split events; unavailable or ambiguous split metadata leaves unavailable rows. These are price returns, not dividend-reinvested total returns; each row discloses its own quote currency without FX conversion. Missing history leaves explicit unavailable rows and one section Source Gap. Missing benchmark history preserves issuer returns, never falls back to SPY, and a benchmark fetch failure also declares a Yahoo Source Gap. The section gap is diagnostic only when the returned issuer history starts 8–14 calendar days after the anniversary (benchmark rows also require benchmark coverage there); later starts and provider or benchmark failures remain material. Values reach the metric reference catalog; section gaps reach synthesis and Historical Research Context, and price-history source IDs are allowed in final synthesis. Web Gather excludes these section gaps and receives no metric catalog.

Historical Context and Market Spotlights render from `report.extras.historicalContext` and `report.extras.spotlights`. The renderer parses them defensively, escapes markdown text, and only includes item-level source references that exist in the final source list.

For market overview reports, a `## What Changed Since Last <horizon> Market Overview` section renders directly after the summary from `report.extras.marketUpdateDelta` (the Market Update Delta). It is a deterministic, no-model-call diff against the most-recent prior same-horizon run: regime label change with flipped drivers, the ranked Mover membership diff, and Predictions from prior same-asset-class market overview runs that resolved since the baseline. When there is no prior same-horizon run it renders a single empty-state line.

## Artifacts

Artifacts are written under `MARKET_BOT_DATA_DIR`, default `data/runs`.

Each research run creates:

```text
data/runs/<run-id>/
  raw/snapshots.json
  normalized/market-snapshots.json
  normalized/market-context.json
  normalized/historical-context.json
  normalized/spotlight-candidates.json  # market overview only
  normalized/spotlight-selection.json  # market overview only
  normalized/movers.json  # market overview only — ranked mover set, baseline for the next Market Update Delta
  normalized/news-sources.json
  normalized/source-gaps.json
  normalized/valuation-comps.json  # equity only — deterministic peer-comps sidecar or null
  normalized/sec-fundamentals.json  # alpha-search only
  normalized/sec-fundamentals-source-gaps.json  # alpha-search only
  normalized/candidate-profiles.json  # alpha-search only
  stages.json
  analytics.json
  report.json
  report.md
  trace.json
  score.json             # written later when predictions become due
  alpha-validation.json  # written later for alpha-search Research Leads
```

`runId` is based on the current ISO timestamp plus a short random suffix.

`trace.json` records command metadata, model names, stage names, source gaps, historical-context audit metadata, Market Spotlight selector audit metadata, Domain Playbook selection audit metadata, token estimate, cost estimate, the Web Subject Profile reuse decision and its reason (`webSubjectProfileReuse`, when the Web Gather ran), prediction retry reasons, and prediction validation errors when present. `startedAt` and `completedAt` use ISO timestamps; `completedAt` is recorded when artifact writing finishes so duration reflects the full run, not just model stages. `analytics.json` records deterministic run counters for source funnels, news dedupe, evidence quality, prediction health (`targetCount` / `targetMet` plus shortfall disclosure; `signalTargetMet` is `null` — printed as `signal floor n/a` — when a run has 0 model predictions), generation-time calibration slices, Verified Market Snapshot freshness, current-run Web Source Roles (`webSources.accepted`/`profileUsed`/`reportCited`/`unused`, recorded only when current-run web evidence is accepted), optional reused Web Subject Profile telemetry (`reusedProfileWebSources`), and run shape. After the run is persisted, the CLI prints a compact digest of these counters to `stderr` (stdout stays reserved for the run-dir path), so the key quality signals are visible without opening the file. `stages.json` includes `spotlight-selection` model output when it runs, with its token and cost estimates included in run totals. It also includes one `peer-median-audit` row when usable comps peers were collected and a report clause compares against a peer median: the quick model labels each such clause `ev-revenue`, `other`, or `absence`, and the Report Integrity Audit prunes an uncited `ev-revenue` clause; a clause the model omits or mislabels falls back to the clause regex, and a provider error or malformed reply falls back for every clause and records a `peer-median-audit-unavailable` post-synthesis warning. Live runs and `replay-stage` share this wiring through `finalizeSynthesis`. A Forecast Disagreement phase that throws publishes a fixed `forecastDisagreement` data gap; `runResearchJob` appends the raw error to `trace.json` only, as a `forecast-disagreement-unavailable` post-synthesis warning. Each model call's `stages.json` row (and `analytics.json:runShape.stages` entry) carries provider-reported `usage` (`inputTokens` including `cachedInputTokens`, `outputTokens`, `reasoningTokens`; a field the provider omits is absent), or `"unknown"` when the provider returned none; `runShape.modelCalls` is the provider-seam ledger of every model call the run made, including collection calls with no stage output such as peer-universe proposals and failed calls (`status: "error"`, `usage: "unknown"`): each row has `stage`, a 1-based per-stage `call` index (equal to the attempt for final synthesis), `model`, a `step` (`round-N` for web-gather and evidence-request, the filing accession for financial-table mapping), and, for Codex exec calls, `codexItems` (completed items counted by type; the expected Code Mode unavailable notice is not counted). `runShape.usageByStage` rolls that ledger up per stage, with `failedCalls`, and a field there is `"unknown"` unless every call in the stage reported it; a failed run writes both into `failure.json:cost`. Each run gets its own ledger, and the `trace.json` and `failure.json` token and cost totals sum it, so collection-only calls count. Thesis-delta narratives record `usage` beside their token estimate. Usage is kept out of later stages' `priorStages` prompt payload. Replays return the usage recorded in the LLM cassette, so cassettes captured before usage existed replay as `"unknown"`. Deterministic Domain Playbook selection is recorded only in the trace audit and subsystem outcomes.

## Scoring

Scoring lives in `src/scoring/index.ts`, `src/scoring/observations.ts`, and `src/scoring/resolver.ts`.

`score` scans every run directory:

1. Load `report.json`.
2. For prediction reports, skip predictions that are already resolved or have reached the max attempt count.
3. Check whether the prediction horizon has elapsed in trading days, counted against the US exchange calendar (`src/scoring/exchange-calendar.ts`) so weekends and market holidays are skipped. A policy-v3 equity close window that is short only on non-US listings (a local holiday the US calendar does not skip) waits without spending an attempt, provided its origin is not quarantined and every window starts within the anchor tolerance; an empty non-US window waits only while the scoring date is still within that tolerance, and a failed or malformed Yahoo fetch never waits: it spends an attempt and records `fetchFailures` in the evidence. This wait and the withheld-session wait (a session the provider still reports as trading) both end 10 days past the due date; after that the missing observation spends attempts, and an abandoned row keeps its withheld sessions in the evidence.
4. Fetch point or window Observations from Yahoo, CoinGecko, FRED, or Tradier.
5. For close-based predictions, use provider-returned sessions: origin is the first available close at or after the report date, and horizon is the Nth available close after origin.
6. Resolve each observable forecast as `hit`, `miss`, `voided`, or unresolved. Conditional Predictions first resolve the antecedent; false antecedents are voided/excluded, true antecedents activate the consequent.
7. Write or update `score.json`.
8. For alpha-search reports with Research Leads, backfill `normalized/candidate-profiles.json` if missing.
9. Validate 5- and 20-trading-day excess returns against `IWM` and write `alpha-validation.json`.
10. Rebuild Alpha validation summaries and candidate watchlist artifacts:

```text
data/alpha-validation/summary.json
data/alpha-validation/summary.md
data/alpha-search/feature-attribution.json
data/alpha-search/feature-attribution.md
data/alpha-search/watchlist.json
data/alpha-search/watchlist.md
data/alpha-search/cohorts.json
data/alpha-search/cohorts.md
```

The Alpha feature-attribution summary buckets deterministic candidate profile features, including available SEC Fundamental Evidence metrics, against Alpha validation outcomes. The Alpha candidate watchlist is rebuilt from per-run candidate profiles and validation sidecars. It tracks first/last seen times, run IDs, latest deterministic candidate profile, deterministic deltas, and latest validation horizons. The Alpha lead cohort summary groups rejected candidates by rejection reason and unbriefed leads by age bucket, then joins any later validation outcomes by symbol. These artifacts are historical research state, not promotion verdicts.

Unresolved predictions are retried up to five attempts. After that, they are marked resolved without an outcome and excluded from calibration metrics.

Alpha validation sidecars and candidate watchlists are historical Research Lead checks, not report predictions. They do not feed calibration. The Alpha validation summary also includes report-only Source Promotion Criteria for discovery source groups; these labels do not promote individual Research Leads or automatically change ranking behavior.

## Calibration

Calibration aggregation lives in `src/scoring/calibration.ts`.

`calibration` reads resolved prediction-score pairs and writes:

```text
data/calibration/summary.json
data/calibration/summary.md
```

The summary includes:

- resolved prediction count;
- overall Brier score and overall hit rate, both omitted entirely when the resolved count is 0 (a
  Brier score of 0 would read as a perfect forecaster rather than as an unmeasured one);
- no overall Brier skill headline: current summaries do not emit `brierSkillScore`, and readers
  drop it from historical summaries whose resolved count is 0;
- reliability bins by stated probability;
- metrics by prediction kind;
- metrics by asset class;
- metrics by job type;
- metrics by market overview horizon bucket;
- metrics by horizon bucket.

When no resolved pairs exist, calibration still writes a summary, but it carries only the counts and
the empty slices: `hitRate` and `brierScore` keys are absent, and both renderers print
"not yet measured (no resolved Predictions)" in their place. Summaries written before that rule
existed still hold zeros on disk, so every reader re-applies it — see
`src/scoring/calibration-invariant.ts`.

Running `calibration` (or the non-blocking side effect after research/score) also prints a stdout
dashboard via `renderCalibrationConsole` in `src/scoring/calibration-console.ts`. Below five resolved
predictions it shows counts and whatever overall Brier metrics exist, with a small-sample warning; at
or above the threshold it adds reliability bins and per-kind / per-horizon Brier skill slices.

## Adding or changing behavior

Common extension points:

| Change                         | Main files                                                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Add an environment variable    | `src/config.ts`, `docs/configuration.md`                                                                                  |
| Add a source adapter           | [Source Provider Contract](./source-provider-contract.md), `src/sources/*`, `src/sources/registry.ts`, source tests       |
| Add a prediction shape         | `src/forecast/observable.ts`, `src/scoring/resolver.ts`, `src/report/schema.ts`, `src/report/markdown.ts`, tests          |
| Change report structure        | `src/domain/report.ts`, `src/report/schema.ts`, `src/report/markdown.ts`, orchestrator prompt shape, tests                |
| Change CLI syntax              | `src/cli/args.ts`, CLI tests, README command docs                                                                         |
| Add or change Domain Playbooks | `prompts/playbooks/registry.json`, `prompts/playbooks/*.md`, `src/research/playbooks.ts`, playbook and orchestrator tests |

Keep changes inside the research-only boundary in [ADR 0001](./adr/0001-research-only-boundary.md) and the observable-forecast boundary in [ADR 0003](./adr/0003-forecasts-scoring-and-calibration.md).
