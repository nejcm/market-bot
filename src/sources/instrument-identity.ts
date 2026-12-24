/**
 * Canonical Instrument Identity derivation for equity ticker runs (ADR 0004).
 *
 * No second quote fetch in the happy path — the ticker quote is already
 * fetched by collectEquity via requestJsonWithQuoteFallback. Derive identity
 * from the already-collected MarketSnapshot.
 *
 * ADR 0004 note: this is run-scoped canonicalization, not a global resolver.
 */

import type { InstrumentIdentity } from "../domain/instrument";
import type { MarketSnapshot } from "../domain/market-data";
import type { SourceGap } from "../domain/sources";
import { sourceGap } from "../domain/source-gaps";

export interface InstrumentIdentityResult {
  readonly identity?: InstrumentIdentity;
  readonly gap?: SourceGap;
}

// Why: without an identity the run lacks its do-not-substitute guard; a missing quote has its own gap.
export function deriveCanonicalInstrumentIdentity(
  marketSnapshots: readonly MarketSnapshot[],
  symbol: string,
): InstrumentIdentityResult {
  const tickerSnapshot = marketSnapshots.find((s) => s.symbol === symbol);
  if (tickerSnapshot?.identity !== undefined) {
    return { identity: tickerSnapshot.identity };
  }
  return {
    // No provider attribution: the ticker quote may arrive via the Massive fallback
    gap: sourceGap({
      source: "instrument-identity",
      message: `No canonical instrument identity derivable for ${symbol}: ticker quote snapshot missing or carries no identity`,
      capability: "market-data",
      cause: "provider-data-missing",
      evidenceQualityImpact: "no-cap",
    }),
  };
}

// Records the code the user typed when the identity gate resolved it to another listing.
export function withListingAlias(
  identity: InstrumentIdentity | undefined,
  inputSymbol: string | undefined,
): InstrumentIdentity | undefined {
  if (inputSymbol === undefined) {
    return identity;
  }
  return {
    ...identity,
    aliases: [
      ...(identity?.aliases ?? []),
      { provider: "user-input", idKind: "symbol", value: inputSymbol },
    ],
  };
}
