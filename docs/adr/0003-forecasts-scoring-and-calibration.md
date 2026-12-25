# Forecasts are scored by code, under rules fixed in advance

A forecast is only useful if nobody can argue later about what it meant or how it did. So the parsed `measurableAs` expression is the forecast: the public claim is rendered from it, and code scores it from public data.

## Forecasting

- The number of forecasts is a soft target. A shortfall is disclosed, never filled, because coin flips added to reach a count make Calibration look better supported than it is.
- Equity instrument runs also price a fixed Event Grid in the same model call. Code picks the events, so every run covers the same set. The model is not shown the Forecast Baseline.
- Calibration guidance may steer probabilities. It never changes how many forecasts are made, their shape, or the evidence they need.

## Scoring

- Each forecast stores its scoring policy version. Changing the clock, price source or adjustment means a new version, and stored forecasts and scores are never rewritten to match. Forecasts without a version stay on v2. Only an audited `score repair --apply` may replace a score, and it keeps the original.
- Policy v3 counts trading sessions the provider actually reported. Exchange calendars schedule retries and never decide an outcome.
- Policy v3 equity closes come from Yahoo alone; no other provider may fill a hole. A failed or incomplete window stays unresolved and is retried.
- Forecasts of the same event from several runs count once, using the earliest.

## Is the model better than a free baseline?

The headline is Paired Skill: Brier(Forecast Baseline) − Brier(model) on the same events. For range, the baseline is a frozen, versioned volatility formula. For direction and relative it is 0.5 by construction, so skill there is against a declared coin flip. Changing the math needs a new version. When its inputs are missing, the baseline is left out with a gap, never defaulted to 0.5. Range also needs a known session count: holiday tables were rejected, because one missed holiday would save a wrong baseline that is never rewritten.

The test is pre-registered so nobody can tune it after seeing results. The values are in `PAIRED_SKILL_POLICY`; changing any of them means changing this record:

- 95% percentile block bootstrap, 2000 resamples, seed 20261020; blocks group a subject's overlapping events.
- At least 30 paired events and 5 blocks.
- `model-better` needs the interval above 0. Acting on it also needs a point estimate of at least 0.01. `baseline-better` needs only an interval below 0: the baseline is free, so the model has to earn its place.
- The 0.01 applies to the point estimate, not the lower bound. The 784-block power figure (80% power at a true 0.01, SD 0.10) assumes this; using the lower bound would need a true effect near 0.02.

Expect `not-yet-decidable` until about 784 independent blocks. Moves shared across subjects on one day are not modeled, so the interval is probably too narrow. Blocking across subjects was tried on 11 sessions and left 4–11 blocks, too few to resample; look again at about 30 sessions. Under strict cross-subject blocking, 784 blocks cannot be reached at a daily cadence.

Forecasts issued before baselines existed stay out: the closes known at issue cannot be proven, so never backfill a baseline.

Decisions are made per kind, from the summary as written that day and never on another slice, only on 2027-01-15 and then every 15 April, July, October and January:

- `model-better` with at least 0.01: keep the model's probabilities and consider an out-of-sample mix.
- `not-yet-decidable`: change nothing.
- `baseline-better`: publish the baseline for that kind and say so in reports.

What the Console shows between those dates is a preview, not a decision.
