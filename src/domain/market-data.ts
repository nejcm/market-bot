import type { InstrumentIdentity } from "./instrument";
import type { AssetClass } from "./job-type";
import type { SourceGap } from "./sources";

export interface MarketSnapshot {
  readonly sourceId: string;
  readonly assetClass: AssetClass;
  readonly symbol: string;
  readonly name?: string;
  readonly identity?: InstrumentIdentity;
  readonly benchmark?: MarketBenchmark;
  readonly price: number;
  readonly changePercent24h: number;
  readonly volume: number;
  readonly marketCap?: number;
  readonly open?: number;
  readonly previousClose?: number;
  readonly averageVolume?: number;
  readonly fiftyDayAverage?: number;
  // Pre-computed issuer fundamentals captured once from the Yahoo quote payload
  // At the single normalize point. Optional: absent for Massive fallback quotes,
  // ETFs/ADRs, or any payload lacking these fields. See ADR 0004.
  readonly fundamentals?: MarketFundamentals;
  // Why: observedAt is the fetch time; judge price age from quoteTimeUtc (ADR 0004).
  readonly observedAt: string;
  readonly quoteTimeUtc?: string;
}

export type MarketSnapshotPriceAsOf =
  | { readonly kind: "quote-time"; readonly instant: string }
  | { readonly kind: "fetch-time-only"; readonly instant: string };

// ISO 4217, plus Yahoo minor-unit codes such as GBp and ZAc.
export function declaredCurrencyCode(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Z]{2}[A-Za-z]$/u.test(value) ? value : undefined;
}

export function resolveMarketSnapshotPriceAsOf(
  snapshot: Pick<MarketSnapshot, "observedAt" | "quoteTimeUtc">,
): MarketSnapshotPriceAsOf {
  return snapshot.quoteTimeUtc === undefined
    ? { kind: "fetch-time-only", instant: snapshot.observedAt }
    : { kind: "quote-time", instant: snapshot.quoteTimeUtc };
}

export function resolveRowPriceAsOf(
  priceAsOf: MarketSnapshotPriceAsOf | undefined,
  fetchTime: string | null | undefined,
): MarketSnapshotPriceAsOf | undefined {
  return (
    priceAsOf ??
    (fetchTime === null || fetchTime === undefined
      ? undefined
      : { kind: "fetch-time-only", instant: fetchTime })
  );
}

// Producers write these phrases and renderers find them by the same text to relabel the instant.
export function marketCapAsOfPhrase(priceAsOf: MarketSnapshotPriceAsOf): string {
  return `market cap as of ${priceAsOf.instant.slice(0, 10)}${priceAsOf.kind === "fetch-time-only" ? " (fetch time)" : ""}`;
}

export function marketCapQuotePhrase(priceAsOf: MarketSnapshotPriceAsOf): string {
  return `market cap (${priceAsOf.kind === "quote-time" ? "quote" : "fetch time"} ${priceAsOf.instant.slice(0, 10)})`;
}

export interface MarketFundamentals {
  readonly trailingPE?: number;
  readonly forwardPE?: number;
  readonly priceToBook?: number;
  readonly bookValue?: number;
  // Forward indicated yield (from dividendRate) in whole-percent units (0.36 -> 0.36%);
  // Not trailingAnnualDividendYield, a fraction whose rate can be in the reporting currency.
  readonly dividendYield?: number;
  readonly epsTrailingTwelveMonths?: number;
  readonly epsForward?: number;
  readonly sharesOutstanding?: number;
  readonly trailingAnnualDividendRate?: number;
  // Yahoo's statement currency; trailingAnnualDividendRate is in it, not the quote currency (BNS: CAD vs USD).
  readonly financialCurrency?: string;
}

export interface MarketBenchmark {
  readonly sourceId: string;
  readonly symbol: string;
  readonly name?: string;
  readonly basis: "sector-etf" | "broad-index";
  readonly sector?: string;
  readonly changePercent24h: number;
  readonly observedAt: string;
}

export interface Mover {
  readonly snapshot: MarketSnapshot;
  readonly rank: number;
  readonly score: number;
  readonly features: MoverFeatures;
}

export interface MoverFeatures {
  readonly movementMagnitude: number;
  readonly benchmarkSymbol?: string;
  readonly benchmarkChangePercent24h?: number;
  readonly relativeChangePercent24h?: number;
  readonly relativeMovementMagnitude?: number;
  readonly liquidityLog: number;
  readonly baseScore: number;
  readonly unusualVolumeRatio?: number;
  readonly unusualVolumeBoost: number;
  readonly gapPercent?: number;
  readonly gapBoost: number;
  readonly finalMultiplier: number;
  readonly reasons: readonly string[];
}

type MarketContextCategory = "fred-macro";

interface MarketContextItem {
  readonly category: MarketContextCategory;
  readonly title: string;
  readonly summary: string;
  readonly sourceIds: readonly string[];
  readonly observedAt: string;
  readonly metrics?: Record<string, number | string>;
}

export interface OhlcvBar {
  /** YYYY-MM-DD (UTC calendar date) */
  readonly date: string;
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  readonly volume: number;
}

// Why: numeric verification matches these keys by name.
export interface IndicatorMap {
  readonly ema10: number | null;
  readonly sma50: number | null;
  readonly sma200: number | null;
  readonly rsi14: number | null;
  readonly macd: number | null;
  readonly macdSignal: number | null;
  readonly macdHistogram: number | null;
  readonly bollUpper: number | null;
  readonly bollMiddle: number | null;
  readonly bollLower: number | null;
  readonly atr14: number | null;
}

export interface VerifiedMarketSnapshot {
  readonly symbol: string;
  readonly assetClass: "equity";
  readonly currency?: string;
  /** YYYY-MM-DD — run/report date (UTC date of the run) */
  readonly analysisDate: string;
  /** ISO timestamp of the underlying payload fetch — original fetch time when served from cache (provenance for the report Source) */
  readonly fetchedAt: string;
  readonly latestSessionDate: string;
  readonly latestSessionStatus?: "unverified";
  readonly ohlcv: OhlcvBar;
  readonly indicators: IndicatorMap;
  /** Last ~30 sessions */
  readonly recentCloses: readonly { readonly date: string; readonly close: number }[];
}

export interface MarketContext {
  readonly assetClass: AssetClass;
  readonly items: readonly MarketContextItem[];
  readonly gaps: readonly SourceGap[];
}
