import { readSecTickerMappings, secRequestInit } from "../alpha-search/sec-discovery";
import type { SourceOptions } from "../config";
import { DAY_MS, SEC_TICKERS_URL } from "../config/shared";
import type { ExportEnvelope, ExportProducer } from "../export-envelope";
import { isRecord, readNumber, readString } from "../guards";
import { collectApeWisdomCandidates, type ApeWisdomCandidate } from "../sources/apewisdom";
import { DEFAULT_RETRY_DELAYS_MS } from "../sources/retry-utils";
import { filingUrl, selectFilingsSince } from "../sources/sec-filing-selection";
import { createSourceRequestContext } from "../sources/source-request";
import {
  isFetchJsonResult,
  type FetchJsonResult,
  type FetchLike,
  type SourceRequestExecutor,
} from "../sources/types";
import type { SourceGap } from "../domain/sources";
import { yahooQuoteSourceRequest } from "../sources/yahoo";
import { readYahooQuoteResults } from "../sources/yahoo-quote-info";

const DEFAULT_EXCHANGE_TIME_ZONE = "America/New_York";

interface TickerCheckFiling {
  readonly form: string;
  readonly filingDate: string;
  readonly url: string;
  readonly items?: readonly string[];
}

interface SecFacts {
  readonly status: "ok" | "empty" | "not-applicable" | "unavailable";
  readonly asOf: string;
  readonly filings: readonly TickerCheckFiling[];
}

// `issuer-confirmed` is reserved: ticker-check reads filing metadata only, never filing text.
interface EarningsFacts {
  readonly status: "provider-estimated" | "issuer-confirmed" | "none-scheduled" | "unavailable";
  readonly asOf: string;
  readonly date?: string;
  readonly sourceUrl?: string;
}

interface AttentionCoverage {
  readonly pagesRequested: number;
  readonly pagesOk: number;
}

interface AttentionFacts {
  readonly status: "ranked" | "unranked" | "unavailable";
  readonly asOf: string;
  readonly coverage: AttentionCoverage;
  readonly rank?: number;
  readonly rank24hAgo?: number;
  readonly mentions?: number;
  readonly mentions24hAgo?: number;
}

interface SymbolFacts {
  readonly sec: SecFacts;
  readonly earnings: EarningsFacts;
  readonly attention: AttentionFacts;
}

export interface TickerCheckExport extends ExportEnvelope<"ticker-check"> {
  readonly days: number;
  readonly symbols: Readonly<Record<string, SymbolFacts>>;
}

export interface TickerCheckInput {
  readonly symbols: readonly string[];
  readonly days: number;
  readonly sourceOptions: SourceOptions;
  readonly apeWisdomFilter: string;
  readonly apeWisdomPageLimit: number;
  readonly now: Date;
  readonly fetchImpl: FetchLike;
  readonly producer: ExportProducer;
  readonly retryDelaysMs?: readonly number[];
  readonly apeWisdomRetryDelaysMs?: readonly number[];
}

// Stale cache fallbacks carry no payload and are never fresh enough to report as current.
function freshJson(result: FetchJsonResult | SourceGap): FetchJsonResult | undefined {
  return isFetchJsonResult(result) && result.rawSnapshot.cacheStatus !== "stale-fallback"
    ? result
    : undefined;
}

const REQUIRED_FILING_COLUMNS = ["form", "filingDate", "accessionNumber", "primaryDocument"];

// A missing or ragged column would read as "no filings", so it counts as an incomplete scan.
function hasRecentFilingsTable(payload: unknown): boolean {
  const recent =
    isRecord(payload) && isRecord(payload.filings) ? payload.filings.recent : undefined;
  if (!isRecord(recent)) {
    return false;
  }
  const lengths = REQUIRED_FILING_COLUMNS.map((column) => {
    const values = recent[column];
    return Array.isArray(values) ? values.length : -1;
  });
  return lengths.every((length) => length >= 0 && length === lengths[0]);
}

function unavailableSec(asOf: string): SecFacts {
  return { status: "unavailable", asOf, filings: [] };
}

async function collectSecFacts(
  request: SourceRequestExecutor,
  symbols: readonly string[],
  sinceDate: string,
  generatedAt: string,
  secUserAgent: string | undefined,
): Promise<ReadonlyMap<string, SecFacts>> {
  const init = secRequestInit(secUserAgent, "application/json");
  const tickers = freshJson(
    await request.json({ url: SEC_TICKERS_URL, adapter: "sec-tickers", init }),
  );
  const cikBySymbol = new Map(
    tickers === undefined
      ? []
      : readSecTickerMappings(tickers.payload).map((mapping) => [mapping.ticker, mapping.cik]),
  );
  if (tickers === undefined || cikBySymbol.size === 0) {
    return new Map(symbols.map((symbol) => [symbol, unavailableSec(generatedAt)]));
  }
  const entries = await Promise.all(
    symbols.map(async (symbol): Promise<[string, SecFacts]> => {
      const cik = cikBySymbol.get(symbol);
      if (cik === undefined) {
        return [
          symbol,
          { status: "not-applicable", asOf: tickers.rawSnapshot.fetchedAt, filings: [] },
        ];
      }
      const submissions = freshJson(
        await request.json({
          url: `https://data.sec.gov/submissions/CIK${cik}.json`,
          adapter: "sec-submissions",
          init,
        }),
      );
      if (submissions === undefined || !hasRecentFilingsTable(submissions.payload)) {
        return [symbol, unavailableSec(submissions?.rawSnapshot.fetchedAt ?? generatedAt)];
      }
      const filings = selectFilingsSince(submissions.payload, sinceDate).map((filing) => ({
        form: filing.form,
        filingDate: filing.filingDate,
        url: filingUrl(cik, filing),
        ...(filing.items !== undefined ? { items: filing.items } : {}),
      }));
      return [
        symbol,
        {
          status: filings.length > 0 ? "ok" : "empty",
          asOf: submissions.rawSnapshot.fetchedAt,
          filings,
        },
      ];
    }),
  );
  return new Map(entries);
}

function exchangeDate(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return exchangeDate(date, DEFAULT_EXCHANGE_TIME_ZONE);
  }
}

function nextEarningsDate(row: Record<string, unknown>, now: Date): string | undefined {
  const timeZone = readString(row, "exchangeTimezoneName") ?? DEFAULT_EXCHANGE_TIME_ZONE;
  const today = exchangeDate(now, timeZone);
  return ["earningsTimestamp", "earningsTimestampStart"]
    .flatMap((key) => {
      const seconds = readNumber(row, key);
      return seconds === undefined ? [] : [exchangeDate(new Date(seconds * 1000), timeZone)];
    })
    .filter((date) => date >= today)
    .toSorted()[0];
}

async function collectEarningsFacts(
  request: SourceRequestExecutor,
  symbols: readonly string[],
  now: Date,
  generatedAt: string,
): Promise<ReadonlyMap<string, EarningsFacts>> {
  const quotes = freshJson(await request.json(yahooQuoteSourceRequest(symbols, "yahoo-ticker")));
  if (quotes === undefined) {
    return new Map(symbols.map((symbol) => [symbol, { status: "unavailable", asOf: generatedAt }]));
  }
  const asOf = quotes.rawSnapshot.fetchedAt;
  const rows = new Map(
    readYahooQuoteResults(quotes.payload).flatMap((row) => {
      const symbol = isRecord(row) ? readString(row, "symbol")?.toUpperCase() : undefined;
      return symbol === undefined || !isRecord(row) ? [] : [[symbol, row] as const];
    }),
  );
  return new Map(
    symbols.map((symbol): [string, EarningsFacts] => {
      const row = rows.get(symbol);
      if (row === undefined) {
        return [symbol, { status: "unavailable", asOf }];
      }
      const date = nextEarningsDate(row, now);
      return [
        symbol,
        date === undefined
          ? { status: "none-scheduled", asOf }
          : { status: "provider-estimated", asOf, date },
      ];
    }),
  );
}

async function collectAttentionFacts(
  request: SourceRequestExecutor,
  symbols: readonly string[],
  filter: string,
  pageLimit: number,
  generatedAt: string,
  retryDelaysMs: readonly number[] | undefined,
): Promise<ReadonlyMap<string, AttentionFacts>> {
  const result = await collectApeWisdomCandidates({
    filter,
    pageLimit,
    request:
      retryDelaysMs === undefined
        ? request
        : { ...request, json: (source) => request.json({ ...source, retryDelaysMs }) },
  });
  const coverage = result.pageCoverage ?? { pagesRequested: 0, pagesOk: 0 };
  const complete = coverage.pagesRequested > 0 && coverage.pagesOk === coverage.pagesRequested;
  const asOf = result.rawSnapshots[0]?.fetchedAt ?? generatedAt;
  const best = new Map<string, ApeWisdomCandidate>();
  for (const candidate of result.candidates) {
    const seen = best.get(candidate.ticker);
    if (seen === undefined || candidate.rank < seen.rank) {
      best.set(candidate.ticker, candidate);
    }
  }
  return new Map(
    symbols.map((symbol): [string, AttentionFacts] => {
      const row = best.get(symbol);
      if (row === undefined) {
        return [symbol, { status: complete ? "unranked" : "unavailable", asOf, coverage }];
      }
      return [
        symbol,
        {
          status: "ranked",
          asOf,
          coverage,
          rank: row.rank,
          mentions: row.mentions,
          ...(row.rank24hAgo !== undefined ? { rank24hAgo: row.rank24hAgo } : {}),
          ...(row.mentions24hAgo !== undefined ? { mentions24hAgo: row.mentions24hAgo } : {}),
        },
      ];
    }),
  );
}

function requireFacts<T>(facts: ReadonlyMap<string, T>, symbol: string): T {
  const value = facts.get(symbol);
  if (value === undefined) {
    throw new Error(`ticker-check produced no facts for ${symbol}`);
  }
  return value;
}

export async function runTickerCheck(input: TickerCheckInput): Promise<TickerCheckExport> {
  const generatedAt = input.now.toISOString();
  const sinceDate = new Date(input.now.getTime() - input.days * DAY_MS).toISOString().slice(0, 10);
  const { request } = createSourceRequestContext(
    input.sourceOptions,
    input.now,
    input.fetchImpl,
    input.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS,
  );
  const [sec, earnings, attention] = await Promise.all([
    collectSecFacts(
      request,
      input.symbols,
      sinceDate,
      generatedAt,
      input.sourceOptions.secUserAgent,
    ),
    collectEarningsFacts(request, input.symbols, input.now, generatedAt),
    collectAttentionFacts(
      request,
      input.symbols,
      input.apeWisdomFilter,
      input.apeWisdomPageLimit,
      generatedAt,
      input.apeWisdomRetryDelaysMs,
    ),
  ]);
  return {
    kind: "ticker-check",
    version: 1,
    generatedAt,
    producer: input.producer,
    days: input.days,
    symbols: Object.fromEntries(
      input.symbols.map((symbol) => [
        symbol,
        {
          sec: requireFacts(sec, symbol),
          earnings: requireFacts(earnings, symbol),
          attention: requireFacts(attention, symbol),
        },
      ]),
    ),
  };
}
