# Saved output is research only

market-bot collects evidence and makes forecasts that public data can prove right or wrong. Saved reports, exports, history and other artifacts never tell anyone what to do: no buy, sell or hold call, sizing, execution or allocation. They also carry no verdict, even though comparable products do: no composite score, grade, quality rank, fair value, DCF target, or under/overvalued label. Show the checks one by one, never a number that sums them up. Providers never call account, order or portfolio endpoints.

## What is allowed close to the line

- **Analyst price targets** from Finnhub may be saved as attributed outside context. They are never our valuation and never count toward completeness.
- **Ordering by an observed quantity**, such as move size, is allowed.
- **Run Chat** may discuss positioning and trades. It is the only place that may: it is not validated and not stored on the server. Extending this beyond chat needs a new ADR.
- **Peer-implied price range** may say the quote is below, within or above a disclosed range, never by what percentage.
- **Reverse DCF** shows only which FCF growth the price implies across a grid of assumptions. It never compares that with an observed value.
- **Lead Theses** exist only in the opt-in `lead-export.json` (`alpha-search --theses`), because its consumer needs a hypothesis it can test. A thesis is a public hypothesis with a confirming event, a price below which it is wrong, and a date. That price is not an order level. No other product surface carries a thesis; an opt-in Replay Capture does hold the raw model reply. The wording check cannot detect a disguised trade call, so this fixed set of fields is what holds the boundary; a new model-written field needs a change here.

## How it is enforced

Wording rules (`src/domain/research-language.ts`) run over model-written prose only, field by field. Quoted filings and news use words like "buy" legitimately, and asking a model to reword a quote would falsify it. Every new report field must therefore be classed as model-written or collected.

These surfaces are exempt, and the list is closed; adding one means changing this record:

- source titles, summaries and snippets, and Extended Evidence titles and summaries;
- text and values built by code: `researchQualityDriver`, `coverageLabel`, `extras.historicalContext`, `extras.catalystCalendar`, `extras.*.gaps`, `extras.metricSections`;
- `predictions[]`, whose claims render from the parsed expression;
- `figureQuotes[].quote` and `.unitQuote`, which code matches against the source and which never render as report prose ([ADR 0006](./0006-non-sec-issuer-coverage.md)).

Exempt text is still sanitized against prompt injection. `report.dataGaps` is not scanned either. That is a known hole, not an exemption: uncited findings are moved there and can carry their wording along.

Web Subject Profile text that trips the rules is withheld with a notice, never reworded or excused. Three attempts to exempt phrases such as "no price target was found" each let a real assertion through, because wording alone cannot tell the two apart.
