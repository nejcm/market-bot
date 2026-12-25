# Financial data rules

Apply these when adding or fixing a metric, parser, or projection. They describe the target: where code falls short, the metric's `label` or `basis` says so. Close such a gap as its own change with its own tests, never as a side effect of an unrelated fix. Forecast scoring rules live in [ADR 0003](./adr/0003-forecasts-scoring-and-calibration.md); the verdict ban in [ADR 0001](./adr/0001-research-only-boundary.md); which SEC tag, web quote or report cell a figure may come from in [filing figures](./filing-figures.md).

## Definitions

Use the textbook formula. A deviation is named in the metric's `label` or `basis` (`freeCashFlowProxy`, `ebitdaProxy`, "period-end invested capital", "latest FY"), and a new deviation needs the same.

- FCF = operating cash flow − capex. FCF margin = FCF / revenue.
- EV = market cap + debt + preferred + noncontrolling interest + redeemable (temporary) equity − cash − short-term investments. Net debt = debt − cash − short-term investments. Long-term securities stay out. Not applicable for depository issuers.
- ROIC = NOPAT / invested capital; NOPAT = operating income × (1 − effective tax rate); invested capital = equity + debt − cash.
- Interest coverage = operating income / interest expense. Current ratio = current assets / current liabilities.
- Payout ratio = dividends / net income. Shareholder yield = (dividends + buybacks) / market cap, stating gross or net of issuance.
- Multi-year growth is a CAGR over complete fiscal years, never the mean of YoY changes.

## Basis, period, currency, scope

- **Flows vs stocks.** Income and cash-flow items are period flows; balance-sheet items are point-in-time, so every return ratio states its balance basis (period-end, beginning, or average).
- **Never mix periods.** Annual, quarterly, YTD, and TTM are distinct. TTM is four quarters summed or FY + YTD − prior YTD (reconciled), never one quarter × 4 unless labeled annualized. Compare quarters YoY, not QoQ. Fiscal years are not calendar years.
- **Point-in-time.** Information becomes public on the filing or release date, not the period end. Baselines and Predictions never use data published after their `infoCutoff`. Valuation joins pair fundamentals with the first verified close on or after the date they became public. A restatement replaces the value but keeps the period identity.
- **Per share.** EPS uses diluted weighted shares; an approximation carries its disclosure note (`ttm:eps-approximation`). Prices and per-share series are split-adjusted. Read buybacks against share-count trend and SBC.
- **Accounting scope.** GAAP/IFRS as filed is the default; non-GAAP figures and company KPIs are labeled. Respect Accounting Scope (continuing vs total operations, parent vs NCI, SEC vs provider basis) and never divide across scopes.
- **Currency.** Keep Quote Currency and Reporting Currency apart and convert at a declared date's FX rate. A currency mismatch suppresses the metric with a gap, never a silent division.

## Applicability

- **Not meaningful beats nonsense.** P/E on negative EPS, margins on near-zero revenue, and EV for banks read `not meaningful` with a reason, never a huge or negative number. Banks, insurers, REITs, and pre-revenue biotech get sector-appropriate metrics or the metric is declared not applicable.
- **Moat and valuation are evidence, not ratings.** Moat sources (intangibles, switching costs, network effects, cost advantage, efficient scale) are backed by numbers such as sustained ROIC above cost of capital; missing evidence is a gap, not "no moat". Valuation is multiples vs own history and a justified Peer Universe plus what the price implies, never what it is "worth".
