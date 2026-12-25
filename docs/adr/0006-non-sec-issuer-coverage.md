# Figures from web pages need a source span that code can match

Companies outside the SEC system (Bursa Malaysia first) have no structured filing data, so their figures come from web pages a model reads. One run published "RM118.8 million" where the source said RM118.58mil, and the citation check passed because it compared only source IDs. US runs have the same risk whenever a claim uses a web source, so the rule covers every run.

## Decision

- **A model figure from the web is published only with a verbatim quote** from a cited source. Code finds the quote in the stored text and matches value, sign, scale, currency and unit. No rounding, no conversion. If the sign, unit or range could be read two ways, it fails.
- **Failure removes the claim and declares a gap.** A bad quote on its own does not sink a claim whose figures are otherwise proven; it is dropped and recorded.
- **A trusted source beside the web source excuses nothing.** We allowed that once, and 39 unchecked figures appeared in 18 claims across 60 runs. Only values that code itself filled in skip the check.
- **Provider summaries never count as source text**, because a model wrote them.
- **For issuer report tables, the model points and code reads.** The model returns only a concept and a cell. Code reads the number and checks label, period, unit, currency and accounting scope, and withholds what it cannot prove.
- **A non-SEC run stops early when it cannot work:** when the listing does not resolve to one company, or when web gathering is off. Both checks come before any model spend.
- **Each supported exchange has a checked-in profile** with its benchmark, currency and trusted report hosts. Without one the run keeps US benchmarks and says so; comparing across currencies is never the fallback.

## Consequences

- Reports lose figures they used to print. Each loss is declared.
- The check proves that the source contains the number, not that the number is about the claim.
- Claims that cite only structured evidence are not checked this way on instrument runs.

The matching rules and their traps are in [filing figures](../filing-figures.md#web-figures).
