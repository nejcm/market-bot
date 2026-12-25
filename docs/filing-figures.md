# Filing figures: selection rules and traps

Read this before changing how a figure is chosen from SEC data, a web page or an issuer report. The principle is in [ADR 0004](./adr/0004-evidence-and-model-stage-pipeline.md) and [ADR 0006](./adr/0006-non-sec-issuer-coverage.md): withhold with a gap rather than guess. Each rule below exists because a real filing broke a simpler one. The code has the exact conditions, and many tests are named after the issuers.

Three rules hold everywhere:

- Absent is not zero. A tagged zero is.
- Equal amounts do not prove that two tags mean the same line. Only the filing's own totals, tags or calculation linkbase prove that.
- When the newest instant is incomplete, publish nothing for "latest". Older complete instants stay as dated history.

## Debt

Code: `sec-debt.ts`, `sec-debt-resolution.ts` in `src/sources/extended-evidence/`. Tests: `tests/debt-resolution.test.ts`, `tests/debt-face-fetch.test.ts`.

- Debt is borrowings without leases. Take a tagged total, else sum separate parts. Never add an alias to the total that contains it.
- Short-term instruments may sit inside current maturities (AMAT) or beside them (GPN). Adding one needs `DebtCurrent` to equal both, or a face statement that foots and shows both rows.
- Commercial paper is never a long-term maturity, so it adds beside it (Apple). Every tagged paper value must be visible in the chosen debt, or the instant is withheld. This also withholds LMT FY2018 and AMGN 2017, whose face labels probably do include the paper; no tag shows it.
- `LongTermDebt` can mean the total or only the noncurrent line. Read its scope from the same filing's lines only (UBER, ADBE, NOW).
- A combined total may be principal, not carrying amount (AVGO, VSAT, LUMN). EV needs carrying amount, so principal never stands in for it (HUT).
- Leases come out of a line only when a tag or same-filing arithmetic places them there: inside for TGT, beside for AVGO FY2023.
- The lines of a published sum come from one filing. Another filing may add an obligation to cover, never vouch for a line (GOOGL, IBM). If two filings of one day disagree, withhold; accession order is not time order (CORZ).
- A borrowing line that was nonzero within 400 days cannot vanish untagged.
- **Zero debt** needs the filing's XBRL instance to tag a borrowing concept as 0 and to hold no unexplained credit. Matching sentences such as "no borrowings outstanding" was tried and dropped: it published false zeros and rejected real ones. The proof still trusts the issuer to have tagged every borrowing.
- Known limit: when a later filing's candidate is withheld, an earlier filing's total that was since restated can be published again.

## Enterprise value

Code: `enterprise-value-bridge.ts`, same directory. Tests: `tests/enterprise-value-bridge.test.ts`.

- Short-term investment concepts are alternatives in priority order, never summed. A second nonzero line the pick does not cover withholds EV, since it may be inside or beside (Allot).
- Gross `HeldToMaturitySecuritiesCurrent` is before the credit-loss allowance and the fair-value tag is not carrying amount, so neither counts as carrying amount or as none (GHM FY2020, HWM Q3 2025).
- Current equity securities add only to a debt-only pick, and the generic equity tag only when current assets foot with it (NVDA). It is usually a long-term holding (META, MRK).
- Temporary equity counts only when assets − liabilities − equity leaves exactly that amount; otherwise it could double count noncontrolling interest.
- Incomplete investments withhold EV and net debt. Incomplete noncontrolling interest, preferred stock or temporary equity withholds EV only.
- An issuer's own investment line counts only when the calculation linkbase places it in current assets and the total foots (eBay).
- Banks and savings institutions (SIC 60xx and 6120) get no EV. SIC 6712 stays out because no registrant uses it; bank holding companies file as 6021. Other lenders keep EV.

## Restatements and history

Code: `financial-statement-period-identity.ts`, `financial-statement-selection.ts`, `financial-statement-share-basis.ts`, same directory.

- The latest filing wins, but only if the period ends on one of that filing's own statement dates. Otherwise the tag may be shifted (CLSK tagged an EPS table a quarter early).
- A roughly 12-month span off the filing's dates that overlaps a real fiscal year is not a fiscal year (CGNX dividends).
- Known limits: a shift onto the prior year-end is not caught; an error repeated in the next filing confirms itself; a six-month change of year-end can drop an old year with no gap.
- Do not join two concepts to extend a series, with these exceptions. Newer revenue periods are added when a filing proves both tags equal on a shared span (KEEL, TAYD). A period without `NetIncomeLoss` takes `ProfitLoss` only when no nonzero noncontrolling-interest income is tagged for it, any zero is the total-attribution tag from a filing that also has the current `ProfitLoss`, and the newest filing that tags both agrees. Operating cash flow picks continuing or total period by period, as described below.
- Never rescale for a split. Mark the older periods and withhold growth across them.
- TTM is FY + YTD − prior YTD with matching periods. A partial period is never annualized for peers.

## Operations scope, cash flow and D&A

- Net margin divides income including noncontrolling interests by revenue, because revenue is consolidated. With discontinued operations it uses continuing income, or is withheld.
- Untagged gross profit is revenue − cost only when both come from one filing and the issuer has no annual `GrossProfit` tag of its own.
- Operating cash flow follows continuing operations where tagged. Capex beside it is unqualified only when the calculation linkbase places it there (AMD, CLFD); a known discontinued part withholds it (HLIT, EBAY).
- A growth rate or cash conversion on a base below 2% of revenue is not meaningful (HLIT +1,666%, NBIS 41.0x).
- Summed depreciation and amortization carries a note unless the calculation linkbase lists exactly those two lines (ORCL, ABBV, GLW). Matching face rows by name was tried and dropped: extension names, nesting and units mean it cannot prove the set of rows (MSFT showed 34.2B against a 28.0B sum).
- Filings in another currency than the issuer's own are convenience translations and are excluded.

## Web figures

Code: `src/research/web-figure-verification.ts`. Tests: `tests/web-figure-verification.test.ts`.

- The rules are allowlists that fail closed, because no list of excluded units or words is ever complete.
- A quote needs three words besides its figures; a bare number matches almost any page. A table row quoted with its unit header (`unitQuote`) needs one, since the row label is the context.
- A table cell takes its unit from the header only when every row between them is understood.
- Signs, ranges, slashes, "points" and glued units are read only where they have one meaning. "M" and "B" alone may be a period ("9M FY2026").
- Code-filled values are skipped only where they stand alone. Text glued to one fails, since no quote can prove it.
- News-only claims need the figure in a stored headline or feed summary, without a quote, because feeds store little else. This does not check what the figure is about.
- On market updates, a typed price or FRED value fails; it must be a metric reference.

## Issuer reports

Code: `src/research/issuer-report-figures.ts`. Tests: `tests/issuer-report-figures.test.ts`.

- Only the exchange's own pages and listed mirrors count as reports.
- An all-numeric date with day and month both 12 or less is ambiguous and not read.
- If a page mentions discontinued or held-for-sale operations, a figure needs a label or caption stating its scope. A bare "Total current assets" is withheld there, because IFRS 5.38 shows those assets on their own line and does not fix whether the total includes them.
- Net margin uses profit including minority interests. Profit to owners never stands in.
- Yahoo trailing EPS below the issuer's own period EPS is withheld with every ratio built on it. EPS that is not below is not thereby confirmed, and says so.
