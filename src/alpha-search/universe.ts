import { readFile } from "node:fs/promises";
import type { AlphaSearchCommand } from "../cli/args";
import type { AppConfig } from "../config";
import { DAY_MS, LISTED_SYMBOL_RE, SEC_TICKERS_URL } from "../config/shared";
import type { SourceGap } from "../domain/sources";
import type { ExportEnvelope, ExportProducer } from "../export-envelope";
import { isRecord, readNumber } from "../guards";
import { progress } from "../progress";
import { collectApeWisdomCandidates, type ApeWisdomCandidate } from "../sources/apewisdom";
import { sanitizeNewsSource } from "../sources/multi-news";
import { secTextRequestInit } from "../sources/sec-filing-proof-fetch";
import { filingUrl, selectFilingsSince, type SecFiling } from "../sources/sec-filing-selection";
import { normalizeFilingText } from "../sources/sec-filing-text";
import { sanitizeModelInputText } from "../sources/model-input-sanitizer";
import {
  createSourceRequestContext,
  SEC_FILING_TEXT_MAX_RESPONSE_BYTES,
} from "../sources/source-request";
import {
  isFetchJsonResult,
  isFetchTextResult,
  type FetchLike,
  type RawSourceSnapshot,
  type SourceRequestExecutor,
} from "../sources/types";
import { yahooNewsAdapter } from "../sources/yahoo-news";
import { readQuoteInfo, readYahooQuoteResults } from "../sources/yahoo-quote-info";
import {
  mergeAlphaSearchCandidates,
  socialAlphaSearchCandidate,
  type AlphaSearchCandidate,
  type AlphaSearchDiscoverySource,
} from "./candidates";
import {
  candidateFromEntry,
  mergeSecCandidates,
  readSecTickerMappings,
  secRequestInit,
  sourceIdFor,
  type SecDiscoveryCandidate,
  type SecDiscoveryResult,
} from "./sec-discovery";
import { rankSocialMomentumCandidates } from "./social-momentum-ranking";
import {
  crossCheckAlphaSearchCandidatesWithYahoo,
  type YahooCandidateValidationResult,
} from "./yahoo-validation";

export const UNIVERSE_COLLECTION_DEADLINE_MS = 90_000;
const UNIVERSE_RETRY_DELAYS_MS = [1000];
const UNIVERSE_MAX_SYMBOLS = 5000;
const SHORTLIST_LIMIT = 16;
export const FILING_EXCERPT_CHARS = 8000;
const DAILY_INDEX_MAX_RESPONSE_BYTES = 20_000_000;
const LOOKBACK_DAYS: Readonly<Record<AlphaSearchCommand["depth"], number>> = { brief: 3, deep: 7 };
// Shortlist order: 8-K first, then periodic reports, then offerings; "424B" covers 424B1-424B8.
const EVENT_FORMS = ["8-K", "10-Q", "10-K", "6-K", "20-F", "40-F", "S-1", "S-3", "424B"];
const FORM_INDEX_NAME_RE = /^form\.(\d{4})(\d{2})(\d{2})\.idx$/u;
const INDEX_LINE_RE =
  /^(?<form>\S+(?: \S+)*)\s{2,}.+?\s+(?<cik>\d{1,10})\s+(?<date>\d{8})\s+(?<file>edgar\/data\/\d+\/(?<accession>\d{10}-\d{2}-\d{6})\.txt)\s*$/u;

interface IndexFiling {
  readonly cik: string;
  readonly form: string;
  readonly filingDate: string;
  readonly accessionNumber: string;
  readonly url: string;
}

interface SecLeadEvent {
  readonly id: string;
  readonly kind: "sec-filing";
  readonly form: string;
  readonly filingDate: string;
  readonly url: string;
  readonly items?: readonly string[];
  readonly excerpt?: string;
}

interface SocialLeadEvent {
  readonly id: string;
  readonly kind: "social";
  readonly asOf: string;
  readonly rank: number;
  readonly mentions: number;
  readonly rank24hAgo?: number;
  readonly mentions24hAgo?: number;
}

interface NewsLeadEvent {
  readonly id: string;
  readonly kind: "news";
  readonly title: string;
  readonly publishedAt: string;
  readonly url?: string;
  readonly publisher?: string;
}

type LeadEvent = SecLeadEvent | SocialLeadEvent | NewsLeadEvent;

export interface ThesisSource {
  readonly id: string;
  readonly url: string;
  readonly kind: "sec-filing" | "press-release" | "news" | "social";
  readonly title: string;
  readonly publishedAt: string;
}

export interface LeadThesis {
  readonly thesis: string;
  readonly confirmingEvent: string;
  readonly falsifiedBelow: number;
  readonly watchUntil: string;
  readonly caseAgainst: string;
  readonly sources: readonly ThesisSource[];
}

export interface ExportLead {
  readonly symbol: string;
  readonly price: number;
  readonly priceAsOf: string;
  readonly discoverySources: readonly AlphaSearchDiscoverySource[];
  readonly events: readonly LeadEvent[];
  readonly thesis?: LeadThesis;
}

type ThesisStatus =
  | "produced"
  | "partial"
  | "no-candidates"
  | "skipped"
  | "provider-unsupported"
  | "failed";

export type ThesisFailure = "timeout" | "auth" | "error";

export interface AlphaSearchLeadExport extends ExportEnvelope<"alpha-search-leads"> {
  readonly runId: string;
  readonly invocation: {
    readonly universeSize: number;
    readonly lookbackDays: number;
    readonly theses: number;
  };
  readonly coverage: {
    readonly secScanned: number;
    readonly secEligible: number;
    readonly secIncomplete: boolean;
    readonly apeWisdomPagesOk: number;
    readonly apeWisdomPagesRequested: number;
  };
  readonly thesisStatus: ThesisStatus;
  readonly thesisFailure?: ThesisFailure;
  readonly leads: readonly ExportLead[];
  readonly rejected: readonly { readonly symbol: string; readonly reason: string }[];
}

export interface UniverseCollection {
  readonly socialRawSnapshots: readonly RawSourceSnapshot[];
  readonly socialSourceGaps: readonly SourceGap[];
  readonly rankedCandidates: ReturnType<typeof rankSocialMomentumCandidates>;
  readonly secDiscovery: SecDiscoveryResult;
  readonly shortlist: readonly AlphaSearchCandidate[];
  readonly yahoo: YahooCandidateValidationResult;
  readonly request: SourceRequestExecutor;
  readonly staleFallbackGaps: readonly SourceGap[];
  readonly leadExport: AlphaSearchLeadExport;
}

export async function readUniverseFile(path: string): Promise<readonly string[]> {
  const text = await readFile(path, "utf8");
  const symbols = [
    ...new Set(
      text
        .split("\n")
        .flatMap((line) => line.replace(/#.*/u, "").split(/[\s,]+/u))
        .filter((token) => token !== "")
        .map((token) => token.toUpperCase()),
    ),
  ];
  const invalid = symbols.find((symbol) => !LISTED_SYMBOL_RE.test(symbol));
  if (invalid !== undefined) {
    throw new Error(`Universe file has an invalid symbol: ${JSON.stringify(invalid.slice(0, 24))}`);
  }
  if (symbols.length === 0 || symbols.length > UNIVERSE_MAX_SYMBOLS) {
    throw new Error(`Expected 1-${String(UNIVERSE_MAX_SYMBOLS)} symbols in the universe file`);
  }
  return symbols;
}

// A deadline failure has no status code, so the retry loop treats it as final.
function deadlineError(): Error {
  return new Error("alpha-search universe collection deadline passed");
}

function withDeadline(fetchImpl: FetchLike, deadlineAt: number): FetchLike {
  return async (input, init) => {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs <= 0) {
      throw deadlineError();
    }
    const signals = [AbortSignal.timeout(remainingMs), ...(init?.signal ? [init.signal] : [])];
    try {
      return await fetchImpl(input, { ...init, signal: AbortSignal.any(signals) });
    } catch (error: unknown) {
      throw Date.now() >= deadlineAt ? deadlineError() : error;
    }
  };
}

function isSecRefusal(gap: SourceGap): boolean {
  return gap.cause === "circuit-open" || /\bstatus (?:403|429)\b/u.test(gap.message);
}

function exchangeDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

// Today's index is not published until the evening, so the window starts yesterday (ET).
export function lookbackDates(now: Date, lookbackDays: number): readonly string[] {
  const today = Date.parse(`${exchangeDate(now)}T12:00:00.000Z`);
  return Array.from({ length: lookbackDays }, (_, index) => new Date(today - (index + 1) * DAY_MS))
    .filter((date) => date.getUTCDay() !== 0 && date.getUTCDay() !== 6)
    .map((date) => date.toISOString().slice(0, 10));
}

function quarterDir(year: number, quarter: number): string {
  return `https://www.sec.gov/Archives/edgar/daily-index/${String(year)}/QTR${String(quarter)}`;
}

function dailyIndexUrl(date: string): string {
  const [year = "", month = "", day = ""] = date.split("-");
  return `${quarterDir(Number(year), Math.ceil(Number(month) / 3))}/form.${year}${month}${day}.idx`;
}

// Newest first; the current quarter's directory then the previous one near a boundary.
// SEC answers 403 (not 404) for a quarter directory it has not created yet.
export function quarterIndexUrls(now: Date): readonly string[] {
  const [year = 0, month = 0] = exchangeDate(now).split("-").map(Number);
  const quarter = Math.ceil(month / 3);
  return [
    `${quarterDir(year, quarter)}/index.json`,
    `${quarterDir(quarter === 1 ? year - 1 : year, quarter === 1 ? 4 : quarter - 1)}/index.json`,
  ];
}

export function publishedFormIndexDates(payload: unknown): readonly string[] {
  const directory = isRecord(payload) ? payload["directory"] : undefined;
  const items = isRecord(directory) ? directory["item"] : undefined;
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .flatMap((item: unknown) => {
      const name = isRecord(item) ? item["name"] : undefined;
      const match = typeof name === "string" ? FORM_INDEX_NAME_RE.exec(name) : null;
      return match === null ? [] : [`${match[1]}-${match[2]}-${match[3]}`];
    })
    .toSorted((left, right) => right.localeCompare(left));
}

function formPriority(form: string): number {
  const index = EVENT_FORMS.findIndex(
    (eventForm) => eventForm === form || (eventForm === "424B" && /^424B\d$/u.test(form)),
  );
  return index === -1 ? EVENT_FORMS.length : index;
}

export function parseDailyFormIndex(text: string): readonly IndexFiling[] {
  return text.split("\n").flatMap((line) => {
    const groups = INDEX_LINE_RE.exec(line.trimEnd())?.groups;
    if (groups === undefined) {
      return [];
    }
    const { form = "", cik = "", date = "", file = "", accession = "" } = groups;
    if (formPriority(form) === EVENT_FORMS.length) {
      return [];
    }
    return [
      {
        cik: cik.padStart(10, "0"),
        form,
        filingDate: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`,
        accessionNumber: accession,
        url: `https://www.sec.gov/Archives/${file}`,
      },
    ];
  });
}

function byEventPriority(
  left: { readonly form: string; readonly filingDate: string },
  right: { readonly form: string; readonly filingDate: string },
): number {
  return (
    formPriority(left.form) - formPriority(right.form) ||
    right.filingDate.localeCompare(left.filingDate)
  );
}

interface SecScan {
  readonly result: SecDiscoveryResult;
  readonly filingsBySymbol: ReadonlyMap<string, readonly IndexFiling[]>;
  readonly eligible: number;
  readonly complete: boolean;
  readonly oldestDate: string | undefined;
}

interface SecGate {
  refused: boolean;
}

function noteSecFailure(gate: SecGate, gap: SourceGap): SourceGap {
  gate.refused ||= isSecRefusal(gap);
  return gap;
}

async function scanUniverseSec(input: {
  readonly symbols: readonly string[];
  readonly now: Date;
  readonly dayCount: number;
  readonly request: SourceRequestExecutor;
  readonly secUserAgent: string | undefined;
  readonly gate: SecGate;
  readonly deadlineAt: number;
}): Promise<SecScan> {
  const empty = { rawSnapshots: [], candidates: [], sourceGaps: [] };
  const tickers = await input.request.json({
    url: SEC_TICKERS_URL,
    adapter: "sec-alpha-search-tickers",
    init: secRequestInit(input.secUserAgent, "application/json"),
  });
  if (!isFetchJsonResult(tickers)) {
    noteSecFailure(input.gate, tickers);
    return {
      result: { ...empty, sourceGaps: [tickers] },
      filingsBySymbol: new Map(),
      eligible: 0,
      complete: false,
      oldestDate: undefined,
    };
  }
  const universe = new Set(input.symbols);
  const mappings = readSecTickerMappings(tickers.payload).filter((mapping) =>
    universe.has(mapping.ticker),
  );
  const mappingsByCik = new Map<string, (typeof mappings)[number][]>();
  for (const mapping of mappings) {
    mappingsByCik.set(mapping.cik, [...(mappingsByCik.get(mapping.cik) ?? []), mapping]);
  }
  const rawSnapshots: RawSourceSnapshot[] = [tickers.rawSnapshot];
  const sourceGaps: SourceGap[] = [];
  const filings: IndexFiling[] = [];
  let complete = true;
  const published: string[] = [];
  for (const [quarterIndex, url] of quarterIndexUrls(input.now).entries()) {
    if (
      published.length >= input.dayCount ||
      input.gate.refused ||
      Date.now() >= input.deadlineAt
    ) {
      break;
    }
    // oxlint-disable-next-line no-await-in-loop -- The previous quarter is read only when this one is short.
    const listing = await input.request.json({
      url,
      adapter: "sec-daily-index-listing",
      init: secRequestInit(input.secUserAgent, "application/json"),
    });
    if (isFetchJsonResult(listing)) {
      rawSnapshots.push(listing.rawSnapshot);
      published.push(...publishedFormIndexDates(listing.payload));
    } else if (
      !(quarterIndex === 0 ? /\bstatus 40[34]\b/u : /\bstatus 404\b/u).test(listing.message)
    ) {
      complete = false;
      sourceGaps.push(noteSecFailure(input.gate, listing));
    }
  }
  if (published.length === 0) {
    complete = false;
  }
  // SEC answers 403 for an index it has not published yet, so only listed files are requested.
  const dates = published.slice(0, input.dayCount);
  for (const date of dates) {
    if (input.gate.refused || Date.now() >= input.deadlineAt) {
      complete = false;
      break;
    }
    // oxlint-disable-next-line no-await-in-loop -- SEC pacing serializes these anyway; a refusal stops the rest.
    const index = await input.request.text({
      url: dailyIndexUrl(date),
      adapter: "sec-daily-form-index",
      maxResponseBytes: DAILY_INDEX_MAX_RESPONSE_BYTES,
      init: secRequestInit(input.secUserAgent, "text/plain"),
    });
    if (isFetchTextResult(index)) {
      rawSnapshots.push(index.rawSnapshot);
      filings.push(...parseDailyFormIndex(index.payload).filter((f) => mappingsByCik.has(f.cik)));
    } else {
      complete = false;
      sourceGaps.push(noteSecFailure(input.gate, index));
    }
  }
  const sorted = filings.toSorted(byEventPriority);
  const candidates: SecDiscoveryCandidate[] = sorted.flatMap((filing) =>
    (mappingsByCik.get(filing.cik) ?? []).map((mapping) =>
      candidateFromEntry(
        {
          form: filing.form,
          filingDate: filing.filingDate,
          accessionNumber: filing.accessionNumber,
          cik: filing.cik,
          sourceId: sourceIdFor(filing.form, filing.cik, filing.accessionNumber),
        },
        mapping,
      ),
    ),
  );
  const filingsBySymbol = new Map<string, IndexFiling[]>();
  for (const filing of sorted) {
    for (const mapping of mappingsByCik.get(filing.cik) ?? []) {
      filingsBySymbol.set(mapping.ticker, [...(filingsBySymbol.get(mapping.ticker) ?? []), filing]);
    }
  }
  return {
    result: {
      rawSnapshots,
      candidates: mergeSecCandidates(candidates).toSorted(
        (left, right) =>
          byEventPriority(left.recentSecFilings[0], right.recentSecFilings[0]) ||
          left.symbol.localeCompare(right.symbol),
      ),
      sourceGaps,
    },
    filingsBySymbol,
    eligible: new Set(mappings.map((mapping) => mapping.ticker)).size,
    complete,
    oldestDate: dates.at(-1),
  };
}

function bestApeWisdomRows(
  candidates: readonly ApeWisdomCandidate[],
  universe: ReadonlySet<string>,
): ReadonlyMap<string, ApeWisdomCandidate> {
  const best = new Map<string, ApeWisdomCandidate>();
  for (const row of candidates) {
    const seen = best.get(row.ticker);
    if (universe.has(row.ticker) && (seen === undefined || row.rank < seen.rank)) {
      best.set(row.ticker, row);
    }
  }
  return best;
}

interface SecLeadDetail {
  readonly filings: ReadonlyMap<string, SecFiling>;
  readonly excerpt?: { readonly accessionNumber: string; readonly text: string };
}

interface DetailCollection<T> {
  readonly bySymbol: ReadonlyMap<string, T>;
  readonly rawSnapshots: readonly RawSourceSnapshot[];
  readonly sourceGaps: readonly SourceGap[];
}

async function collectSecLeadDetails(input: {
  readonly shortlist: readonly AlphaSearchCandidate[];
  readonly filingsBySymbol: ReadonlyMap<string, readonly IndexFiling[]>;
  readonly sinceDate: string;
  readonly request: SourceRequestExecutor;
  readonly secUserAgent: string | undefined;
  readonly gate: SecGate;
  readonly deadlineAt: number;
}): Promise<DetailCollection<SecLeadDetail> & { readonly complete: boolean }> {
  const bySymbol = new Map<string, SecLeadDetail>();
  const rawSnapshots: RawSourceSnapshot[] = [];
  const sourceGaps: SourceGap[] = [];
  let complete = true;
  for (const candidate of input.shortlist) {
    const indexFilings = input.filingsBySymbol.get(candidate.symbol) ?? [];
    if (candidate.secCik === undefined || indexFilings.length === 0) {
      continue;
    }
    if (input.gate.refused || Date.now() >= input.deadlineAt) {
      complete = false;
      break;
    }
    // oxlint-disable-next-line no-await-in-loop -- One lead at a time so the deadline and a refusal stop the queue.
    const submissions = await input.request.json({
      url: `https://data.sec.gov/submissions/CIK${candidate.secCik}.json`,
      adapter: "sec-submissions",
      init: secRequestInit(input.secUserAgent, "application/json"),
    });
    if (!isFetchJsonResult(submissions)) {
      complete = false;
      sourceGaps.push(noteSecFailure(input.gate, submissions));
      continue;
    }
    rawSnapshots.push(submissions.rawSnapshot);
    const filings = new Map(
      selectFilingsSince(submissions.payload, input.sinceDate).map((filing) => [
        filing.accessionNumber,
        filing,
      ]),
    );
    const textFiling = indexFilings
      .map((filing) => filings.get(filing.accessionNumber))
      .find((filing) => filing !== undefined);
    if (textFiling === undefined || input.gate.refused || Date.now() >= input.deadlineAt) {
      bySymbol.set(candidate.symbol, { filings });
      continue;
    }
    // oxlint-disable-next-line no-await-in-loop -- Same reason as the submissions fetch above.
    const text = await input.request.text({
      url: filingUrl(candidate.secCik, textFiling),
      adapter: "sec-filing-text",
      maxResponseBytes: SEC_FILING_TEXT_MAX_RESPONSE_BYTES,
      init: secTextRequestInit(input.secUserAgent),
    });
    if (!isFetchTextResult(text)) {
      sourceGaps.push(noteSecFailure(input.gate, text));
      bySymbol.set(candidate.symbol, { filings });
      continue;
    }
    rawSnapshots.push(text.rawSnapshot);
    bySymbol.set(candidate.symbol, {
      filings,
      excerpt: {
        accessionNumber: textFiling.accessionNumber,
        text:
          sanitizeModelInputText(normalizeFilingText(text.payload), {
            profile: "sec-filing",
            fieldRole: "prose",
            maxChars: FILING_EXCERPT_CHARS,
          }).text ?? "",
      },
    });
  }
  return { bySymbol, rawSnapshots, sourceGaps, complete };
}

async function collectLeadNews(input: {
  readonly shortlist: readonly AlphaSearchCandidate[];
  readonly command: AlphaSearchCommand;
  readonly newsLimit: number;
  readonly fetchedAt: string;
  readonly request: SourceRequestExecutor;
  readonly deadlineAt: number;
}): Promise<DetailCollection<readonly NewsLeadEvent[]>> {
  const bySymbol = new Map<string, readonly NewsLeadEvent[]>();
  const rawSnapshots: RawSourceSnapshot[] = [];
  const sourceGaps: SourceGap[] = [];
  for (const { symbol } of input.shortlist) {
    if (Date.now() >= input.deadlineAt) {
      break;
    }
    // oxlint-disable-next-line no-await-in-loop -- One lead at a time so the deadline stops the queue.
    const news = await yahooNewsAdapter.collect({
      command: { jobType: "equity", assetClass: "equity", symbol, depth: input.command.depth },
      fetchedAt: input.fetchedAt,
      newsLimit: input.newsLimit,
      cryptoMoverLimit: 0,
      request: input.request,
    });
    rawSnapshots.push(...news.rawSnapshots);
    sourceGaps.push(...news.sourceGaps);
    bySymbol.set(
      symbol,
      news.newsSources
        .flatMap((source) => {
          const safe = sanitizeNewsSource(source, "yahoo-news").source;
          return safe === undefined ? [] : [safe];
        })
        .map((source, index) => ({
          id: `${symbol}:news:${String(index + 1)}`,
          kind: "news",
          title: source.title,
          publishedAt: source.fetchedAt,
          ...(source.url?.startsWith("https://") === true ? { url: source.url } : {}),
          ...(source.publisher !== undefined ? { publisher: source.publisher } : {}),
        })),
    );
  }
  return { bySymbol, rawSnapshots, sourceGaps };
}

function quotePrices(
  yahoo: YahooCandidateValidationResult,
): ReadonlyMap<string, { readonly price: number; readonly priceAsOf: string }> {
  const [snapshot] = yahoo.rawSnapshots;
  if (snapshot === undefined) {
    return new Map();
  }
  return new Map(
    readYahooQuoteResults(snapshot.payload).flatMap((row) => {
      const quote = readQuoteInfo(row);
      if (quote?.price === undefined || !Number.isFinite(quote.price) || quote.price <= 0) {
        return [];
      }
      const marketTime = isRecord(row) ? readNumber(row, "regularMarketTime") : undefined;
      const priceAsOf =
        marketTime === undefined ? snapshot.fetchedAt : new Date(marketTime * 1000).toISOString();
      return [[quote.symbol, { price: quote.price, priceAsOf }] as const];
    }),
  );
}

function secEvents(
  symbol: string,
  indexFilings: readonly IndexFiling[],
  detail: SecLeadDetail | undefined,
): readonly SecLeadEvent[] {
  return indexFilings.map((filing) => {
    const known = detail?.filings.get(filing.accessionNumber);
    const excerpt =
      detail?.excerpt?.accessionNumber === filing.accessionNumber && detail.excerpt.text !== ""
        ? detail.excerpt.text
        : undefined;
    return {
      id: `${symbol}:sec:${filing.accessionNumber}`,
      kind: "sec-filing",
      form: filing.form,
      filingDate: filing.filingDate,
      url: known === undefined ? filing.url : filingUrl(filing.cik, known),
      ...(known?.items !== undefined ? { items: known.items } : {}),
      ...(excerpt !== undefined ? { excerpt } : {}),
    };
  });
}

function socialEvent(
  symbol: string,
  row: ApeWisdomCandidate | undefined,
  asOf: string,
): readonly SocialLeadEvent[] {
  return row === undefined
    ? []
    : [
        {
          id: `${symbol}:social:apewisdom`,
          kind: "social",
          asOf,
          rank: row.rank,
          mentions: row.mentions,
          ...(row.rank24hAgo !== undefined ? { rank24hAgo: row.rank24hAgo } : {}),
          ...(row.mentions24hAgo !== undefined ? { mentions24hAgo: row.mentions24hAgo } : {}),
        },
      ];
}

export async function collectUniverseAlphaSearch(input: {
  readonly command: AlphaSearchCommand;
  readonly universeFile: string;
  readonly config: AppConfig;
  readonly now: Date;
  readonly runId: string;
  readonly producer: ExportProducer;
  readonly fetchImpl: FetchLike;
  readonly retryDelaysMs?: readonly number[];
  readonly collectionDeadlineMs?: number;
}): Promise<UniverseCollection> {
  const symbols = await readUniverseFile(input.universeFile);
  const theses = input.command.theses ?? 0;
  const shortlistLimit = theses > 0 ? Math.min(2 * theses, SHORTLIST_LIMIT) : SHORTLIST_LIMIT;
  const deadlineAt = Date.now() + (input.collectionDeadlineMs ?? UNIVERSE_COLLECTION_DEADLINE_MS);
  const { sourceOptions, alphaSearchOptions } = input.config;
  const { secUserAgent } = sourceOptions;
  const generatedAt = input.now.toISOString();
  const { request, staleFallbackGaps } = createSourceRequestContext(
    sourceOptions,
    input.now,
    withDeadline(input.fetchImpl, deadlineAt),
    input.retryDelaysMs ?? UNIVERSE_RETRY_DELAYS_MS,
  );
  const lookbackDays = LOOKBACK_DAYS[input.command.depth];
  const gate: SecGate = { refused: false };
  const universe = new Set(symbols);

  progress("alpha-search: universe social rows and SEC form index");
  const [apeWisdom, scan] = await Promise.all([
    collectApeWisdomCandidates({
      filter: alphaSearchOptions.apeWisdomFilter,
      pageLimit:
        input.command.depth === "deep"
          ? alphaSearchOptions.apeWisdomDeepPageLimit
          : alphaSearchOptions.apeWisdomBriefPageLimit,
      request,
    }),
    scanUniverseSec({
      symbols,
      now: input.now,
      dayCount: lookbackDates(input.now, lookbackDays).length,
      request,
      secUserAgent,
      gate,
      deadlineAt,
    }),
  ]);
  const socialRows = bestApeWisdomRows(apeWisdom.candidates, universe);
  const rankedCandidates = rankSocialMomentumCandidates({
    candidates: apeWisdom.candidates.filter((row) => universe.has(row.ticker)),
    candidateLimit: universe.size,
  });
  const socialOnly = [...socialRows.values()]
    .filter((row) => !scan.filingsBySymbol.has(row.ticker))
    .toSorted((left, right) => left.rank - right.rank)
    .map((row) => row.ticker);
  const rankedSymbols = [
    ...scan.result.candidates.map((candidate) => candidate.symbol),
    ...socialOnly,
  ];
  const candidatesBySymbol = new Map(
    mergeAlphaSearchCandidates([
      ...scan.result.candidates,
      ...rankedCandidates.map((candidate) => socialAlphaSearchCandidate(candidate)),
    ]).map((candidate) => [candidate.symbol, candidate]),
  );
  const shortlist = rankedSymbols
    .slice(0, shortlistLimit)
    .flatMap((symbol) => candidatesBySymbol.get(symbol) ?? []);

  progress("alpha-search: universe lead details");
  const [secDetails, quotesAndNews] = await Promise.all([
    collectSecLeadDetails({
      shortlist,
      filingsBySymbol: scan.filingsBySymbol,
      sinceDate: scan.oldestDate ?? generatedAt.slice(0, 10),
      request,
      secUserAgent,
      gate,
      deadlineAt,
    }),
    (async () => {
      const yahoo = await crossCheckAlphaSearchCandidatesWithYahoo({
        candidates: shortlist,
        candidateLimit: shortlist.length,
        request,
        // The universe is the caller's own list, so the large-cap ceiling would hide most of it.
        eligibility: { ...alphaSearchOptions, maxMarketCap: Number.POSITIVE_INFINITY },
        fetchedAt: generatedAt,
        ...(sourceOptions.massiveApiKey !== undefined
          ? { massiveApiKey: sourceOptions.massiveApiKey }
          : {}),
      });
      const news = await collectLeadNews({
        shortlist,
        command: input.command,
        newsLimit: sourceOptions.newsLimit,
        fetchedAt: generatedAt,
        request,
        deadlineAt,
      });
      return { yahoo, news };
    })(),
  ]);
  const { yahoo, news } = quotesAndNews;
  const prices = quotePrices(yahoo);
  const socialAsOf = apeWisdom.rawSnapshots[0]?.fetchedAt ?? generatedAt;
  const pageCoverage = apeWisdom.pageCoverage ?? { pagesRequested: 0, pagesOk: 0 };
  const leads = shortlist.flatMap((candidate): ExportLead[] => {
    const quote = prices.get(candidate.symbol);
    return quote === undefined
      ? []
      : [
          {
            symbol: candidate.symbol,
            ...quote,
            discoverySources: candidate.discoverySources,
            events: [
              ...secEvents(
                candidate.symbol,
                scan.filingsBySymbol.get(candidate.symbol) ?? [],
                secDetails.bySymbol.get(candidate.symbol),
              ),
              ...socialEvent(candidate.symbol, socialRows.get(candidate.symbol), socialAsOf),
              ...(news.bySymbol.get(candidate.symbol) ?? []),
            ],
          },
        ];
  });
  const shortlisted = new Set(shortlist.map((candidate) => candidate.symbol));
  const rejected = [
    ...shortlist
      .filter((candidate) => !prices.has(candidate.symbol))
      .map((candidate) => ({ symbol: candidate.symbol, reason: "no-price" })),
    ...rankedSymbols
      .filter((symbol) => !shortlisted.has(symbol))
      .map((symbol) => ({ symbol, reason: "not-shortlisted" })),
  ];
  const secIncomplete = !scan.complete || !secDetails.complete;

  return {
    socialRawSnapshots: [...apeWisdom.rawSnapshots, ...news.rawSnapshots],
    socialSourceGaps: [...apeWisdom.sourceGaps, ...news.sourceGaps],
    rankedCandidates,
    secDiscovery: {
      rawSnapshots: [...scan.result.rawSnapshots, ...secDetails.rawSnapshots],
      candidates: scan.result.candidates,
      sourceGaps: [...scan.result.sourceGaps, ...secDetails.sourceGaps],
    },
    shortlist,
    yahoo,
    request,
    staleFallbackGaps,
    leadExport: {
      kind: "alpha-search-leads",
      version: 1,
      generatedAt,
      producer: input.producer,
      runId: input.runId,
      invocation: { universeSize: symbols.length, lookbackDays, theses },
      coverage: {
        secScanned: scan.complete ? scan.eligible : 0,
        secEligible: scan.eligible,
        secIncomplete,
        apeWisdomPagesOk: pageCoverage.pagesOk,
        apeWisdomPagesRequested: pageCoverage.pagesRequested,
      },
      thesisStatus: "skipped",
      leads,
      rejected,
    },
  };
}
