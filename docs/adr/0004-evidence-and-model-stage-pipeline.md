# Code owns what can be checked; a gap beats a wrong number

Research needs a model to read prose, but a model also states wrong numbers with confidence. Code therefore owns whatever is stable and checkable: structured facts, formulas, units, periods, reconciliation, citations. A model owns what varies by issuer: labels, classification, prose. A model never has the last word on a number, and whatever neither side can prove becomes a declared Source Gap.

## What follows from it

- **Withhold, do not infer.** Missing data is never read as zero, an older amount never stands in for a newer incomplete one, and related accounting concepts are not joined to make a longer series. The few exceptions each need a proof from the filing itself. We lose figures that are probably right, on purpose. The rules, and the filings that forced them, are in [filing figures](../filing-figures.md).
- **Coverage is decided before collection.** The Source Plan is frozen from the command and checked-in policy. Credentials and results cannot change it, so a missing provider shows up as a gap.
- **Evidence Quality is computed.** No model can set or lower it. It rates our sourcing; Equity Analysis Completeness separately rates what the issuer reports.
- **The model proposes, assembly decides.** Final synthesis returns a draft. Code validates it, prunes unsupported claims and asks for bounded repairs. Unknown citations go back to the model with hints and are never rewritten by code, which cannot know what the model meant.
- **Numbers in prose are references.** The model writes `<<metric:section.id>>` and code fills in the value, label and citation. Tokens sit inline, so repair, citations and replays of older outputs work unchanged. The only automatic fix is a missing `metric:` prefix on an exact catalog ID; rejecting that cost up to three full repairs a run.
- **A model never authors the peer set.** It may nominate; code checks listing, size and industry.
- **Current evidence only.** Anything published after the run's cutoff is excluded. Stale cache and earlier reports are context or audit material, never current data.

## Pipeline choices

- Deep runs keep the specialist and Coverage Panel path because it measured stronger, at the cost of more tokens and time. Removing a stage follows [ADR 0005](./0005-testing-and-replay.md).
- Alpha-search stays deterministic, apart from opt-in Lead Theses. Its candidates are not forecasts and are not promoted by score.
- Reading untagged 6-K tables with a model is built and tested but off in production. Turning it on needs a decision about how those figures rank against tagged ones, not just a passing evaluation.
