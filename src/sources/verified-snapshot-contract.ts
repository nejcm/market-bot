import type { IndicatorMap, MarketSnapshot, VerifiedMarketSnapshot } from "../domain/market-data";
import type { Source } from "../domain/sources";
import { verifiedMarketSnapshotSourceId } from "./verified-market-snapshot";

type RequiredKeys<T> = {
  [Key in keyof T]-?: Pick<T, Key> extends Required<Pick<T, Key>> ? Key : never;
}[keyof T];

const ALLOWED_PROMPT_MARKET_SNAPSHOT_KEYS = [
  "sourceId",
  "assetClass",
  "symbol",
  "name",
  "identity",
  "benchmark",
  "price",
  "changePercent24h",
  "volume",
  "marketCap",
  "open",
  "previousClose",
  "averageVolume",
  "fiftyDayAverage",
  "fundamentals",
  "observedAt",
] as const satisfies readonly (keyof MarketSnapshot)[];

type MissingRequiredPromptKey = Exclude<
  RequiredKeys<MarketSnapshot>,
  (typeof ALLOWED_PROMPT_MARKET_SNAPSHOT_KEYS)[number]
>;

const CHECKED_ALLOWED_PROMPT_MARKET_SNAPSHOT_KEYS: MissingRequiredPromptKey extends never
  ? typeof ALLOWED_PROMPT_MARKET_SNAPSHOT_KEYS
  : never = ALLOWED_PROMPT_MARKET_SNAPSHOT_KEYS;
const ALLOWED_PROMPT_MARKET_SNAPSHOT_KEY_SET = new Set<string>(
  CHECKED_ALLOWED_PROMPT_MARKET_SNAPSHOT_KEYS,
);

// Why: an allowlist, so new snapshot fields stay hidden from the model, and key order changes
// Prompt bytes (ADR 0004).
export function forPrompt(snapshots: readonly MarketSnapshot[]): readonly MarketSnapshot[] {
  return snapshots.map(
    (snapshot) =>
      Object.fromEntries(
        Object.entries(snapshot).filter(([key]) => ALLOWED_PROMPT_MARKET_SNAPSHOT_KEY_SET.has(key)),
      ) as MarketSnapshot,
  );
}

// Why: numeric verification matches these keys by name.
export const INDICATOR_KEYS = [
  "ema10",
  "sma50",
  "sma200",
  "rsi14",
  "macd",
  "macdSignal",
  "macdHistogram",
  "bollUpper",
  "bollMiddle",
  "bollLower",
  "atr14",
] as const satisfies readonly (keyof IndicatorMap)[];

// Single construction point for the citeable report Source ID. Used by the
// Report source list, evidence payload, and scoring anchor quarantine.
export function verifiedSnapshotSourceId(symbol: string): string {
  return verifiedMarketSnapshotSourceId(symbol);
}

export function verifiedSnapshotSource(snapshot: VerifiedMarketSnapshot): Source {
  const latestSessionUnverified = snapshot.latestSessionStatus === "unverified";
  return {
    id: verifiedSnapshotSourceId(snapshot.symbol),
    title: latestSessionUnverified
      ? `${snapshot.symbol} market snapshot (OHLCV + indicators, unverified latest session ${snapshot.latestSessionDate})`
      : `${snapshot.symbol} verified market snapshot (OHLCV + indicators, ${snapshot.latestSessionDate})`,
    fetchedAt: snapshot.fetchedAt,
    kind: "market-data",
    assetClass: "equity",
    symbol: snapshot.symbol,
    provider: "yahoo",
    ...(latestSessionUnverified
      ? {
          latestSessionDate: snapshot.latestSessionDate,
          latestSessionStatus: "unverified" as const,
        }
      : {}),
  };
}

// Citation rule injected into every stage prompt alongside the snapshot.
// The key enumeration derives from INDICATOR_KEYS so it cannot drift from the schema.
export function verifiedSnapshotCitationRule(symbol: string): string {
  return `Exact indicator values (${INDICATOR_KEYS.join(", ")}) MUST cite source ID "${verifiedSnapshotSourceId(symbol)}". Do not state indicator values that are not present in verifiedMarketSnapshot. Current-session price values cite the market-data source. Never mix bar-close indicators with live quote price in one claim — they legitimately disagree intraday.`;
}

export function missingVerifiedSnapshotGapText(symbol: string): string {
  return `No Verified Market Snapshot for ${symbol}: exact numeric technical-indicator claims are ungrounded for this run`;
}
