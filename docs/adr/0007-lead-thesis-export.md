# ADR 0007: Lead thesis export

## Status

Accepted. Amends [ADR 0001](./0001-research-only-boundary.md).

## Context

`alpha-search --universe <file>` writes a deterministic Lead Export (`lead-export.json`) for an external
consumer. That consumer needs, per lead, a public hypothesis with observable falsifiers; ADR 0001 requires a
per-field authored/collected classification for every new surface and keeps persisted output free of trade
conclusions. The research-only matcher is lexical: it cannot prove a hypothesis is not a disguised trade call,
so this ADR fixes what the surface may hold.

## Decision

- **Opt-in surface only.** Lead Theses exist only in `lead-export.json`, and only with `--theses <n>` (default
  0). They never reach `report.json`, Markdown, history, the run index, search entries, scoring or the Console.
  Standard report and manifest readers, scoring and the index ignore the sidecar (tested). The one existing
  exception is opt-in Replay Capture (`MARKET_BOT_CAPTURE_REPLAY`, [ADR 0005](./0005-testing-and-replay.md)),
  whose `replay/llm-cassette.json` holds the raw Codex reply, including theses the screen later drops.
- **Allowed content.** A Lead Thesis is a public hypothesis plus observable falsifiers: `confirmingEvent` (a
  public event), `falsifiedBelow` (a positive price below the lead's quoted price) and `watchUntil` (at most 42
  days out). No buy/sell/hold call, sizing, entry or exit instruction, price target, fair value or reader advice.
  `falsifiedBelow` is an invalidation level for the hypothesis, not an order level.
- **Per-field classification.**
  - Authored: `thesis`, `confirmingEvent`, `caseAgainst`. Each is screened on its own with
    `violatesResearchOnly`; a trip drops that lead's thesis. Authored text never enters source gaps, traces,
    diagnostics, failure codes or `rejected` reasons; those carry fixed codes only.
  - Model-chosen, code-checked: `falsifiedBelow`, `watchUntil`, cited source IDs.
  - Collected: every event field (`events[].excerpt` up to 8000 characters of primary-document text, news
    `title` and `publisher`, filing form, items, dates, URLs, social counts) and each thesis `sources[]` entry,
    which code builds from the cited event, never from model text.
- **Evidence only.** Codex alone writes theses, from collected evidence only (no web search, no tools,
  read-only sandbox), in one batched JSON call with a 150 s deadline. Any other provider yields
  `thesisStatus: "provider-unsupported"` without a call.
- **Untrusted input.** Filing excerpts are sanitized with the model-input sanitizer at collection and again
  before the prompt; news titles and publishers likewise. The prompt fences evidence as untrusted data and
  appends the standard untrusted-input rule.
- **Citations.** Source IDs are scoped per symbol (`<SYM>:sec:<accession>`, `<SYM>:news:<n>`). Citing another
  symbol's ID, an unknown ID, or no `sec-filing`/`press-release` source fails that lead's thesis.
- **Status.** `thesisStatus` is `skipped`, `provider-unsupported`, `no-candidates`, `produced`, `partial` or
  `failed`; `failed` carries `thesisFailure` (`timeout`, `auth` or `error`), never model or CLI text.

## Consequences

- The default alpha-search and every research report stay research-only and unchanged.
- A new authored field, or any thesis text on another surface, needs an amendment to this ADR.
- The lexical screen limits wording, not intent; the field set and observable-falsifier rule carry the boundary.
