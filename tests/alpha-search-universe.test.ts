import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  lookbackDates,
  parseDailyFormIndex,
  publishedFormIndexDates,
  quarterIndexUrls,
  readUniverseFile,
  UNIVERSE_COLLECTION_DEADLINE_MS,
} from "../src/alpha-search/universe";
import { runAlphaSearchWorkflow } from "../src/alpha-search/workflow";
import { parseArgs } from "../src/cli/args";
import type { AlphaSearchCommand } from "../src/cli/job-registry";
import type { AppConfig } from "../src/config";
import { resetSourceResilienceForTests } from "../src/sources/source-request";
import type { FetchLike } from "../src/sources/types";

const NOW = new Date("2026-12-09T22:00:00.000Z");
const FIXTURE_DIR = join(import.meta.dir, "fixtures", "export-contract");
const TEST_SEC_USER_AGENT = "market-bot test example@example.com";
const FIXTURE_RUN_ID = "2026-12-09T22-00-00-000Z-00000000";
const FIXTURE_PRODUCER = { gitSha: "0000000000000000000000000000000000000000", dirty: false };

const tempDirs: string[] = [];

afterEach(async () => {
  resetSourceResilienceForTests();
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "market-bot-alpha-universe-"));
  tempDirs.push(dir);
  return dir;
}

async function fixture(name: string): Promise<unknown> {
  return JSON.parse(await readFile(join(FIXTURE_DIR, name), "utf8"));
}

function config(dataDir: string): AppConfig {
  return {
    provider: "openai",
    quickModel: "quick",
    synthesisModel: "synthesis",
    modelTimeoutMs: 120_000,
    dataDir,
    promptDir: "prompts",
    sourceOptions: {
      equityMoverLimit: 3,
      cryptoMoverLimit: 3,
      newsLimit: 3,
      sourceTimeoutMs: 1000,
      secUserAgent: TEST_SEC_USER_AGENT,
    },
    evidenceRequestOptions: { maxRounds: 0, maxToolCalls: 0, sourceBudget: 0 },
    webGatherOptions: { maxRounds: 0, maxToolCalls: 0, sourceBudget: 0 },
    webGatherDisabled: false,
    webProfileReuseDaysBySubjectKind: { company: 30, "crypto-asset": 7, theme: 7 },
    alphaSearchOptions: {
      apeWisdomFilter: "all-stocks",
      apeWisdomBriefPageLimit: 1,
      apeWisdomDeepPageLimit: 1,
      validationCandidateLimit: 25,
      leadLimit: 15,
      topCandidateLimit: 15,
      secDiscoveryLimit: 25,
      secFormTypes: ["S-1"],
      minPrice: 0.5,
      minVolume: 100_000,
      minMarketCap: 50_000_000,
      maxMarketCap: 10_000_000_000,
    },
  };
}

function indexFile(rows: readonly string[]): string {
  return [
    "Description:           Daily Index of EDGAR Dissemination Feed by Form Type",
    "Last Data Received:    Dec 08, 2026",
    "",
    "Form Type   Company Name                                                  CIK         Date Filed  File Name",
    "-".repeat(140),
    ...rows,
  ].join("\n");
}

// Same shape as EDGAR's daily-index/<yyyy>/QTR<n>/index.json listing.
function quarterListing(stamps: readonly string[]): Response {
  return Response.json({
    directory: {
      item: stamps.flatMap((stamp) =>
        ["company", "form", "master"].map((kind) => ({
          "last-modified": "12/08/2026 10:02:32 PM",
          name: `${kind}.${stamp}.idx`,
          type: "file",
          href: `${kind}.${stamp}.idx`,
          size: "708 KB",
        })),
      ),
      name: "daily-index/2026/QTR4/",
      "parent-dir": "../",
    },
  });
}

async function realQtr4Listing(): Promise<unknown> {
  return JSON.parse(
    await readFile(
      join(import.meta.dir, "fixtures", "sec-daily-index", "qtr4-2026-index.json"),
      "utf8",
    ),
  );
}

function indexRow(form: string, company: string, cik: number, date: string, seq: string): string {
  const accession = `${String(cik).padStart(10, "0")}-26-${seq}`;
  return `${form.padEnd(12)}${company.padEnd(62)}${String(cik).padEnd(12)}${date.padEnd(12)}edgar/data/${String(cik)}/${accession}.txt`;
}

function submissions(
  rows: readonly {
    form: string;
    accessionNumber: string;
    primaryDocument: string;
    items: string;
  }[],
): unknown {
  return {
    filings: {
      recent: {
        form: rows.map((row) => row.form),
        filingDate: rows.map(() => "2026-12-08"),
        accessionNumber: rows.map((row) => row.accessionNumber),
        primaryDocument: rows.map((row) => row.primaryDocument),
        items: rows.map((row) => row.items),
      },
    },
  };
}

type Route = (url: string) => Response | undefined;

function fakeFetch(routes: readonly Route[], requestedUrls: string[]): FetchLike {
  return async (input) => {
    const url = String(input);
    requestedUrls.push(url);
    for (const route of routes) {
      const response = route(url);
      if (response !== undefined) {
        return response;
      }
    }
    return new Response("not found", { status: 404 });
  };
}

const canonicalRoutes: readonly Route[] = [
  (url) =>
    url.endsWith("/daily-index/2026/QTR4/index.json")
      ? quarterListing(["20261204", "20261207", "20261208"])
      : undefined,
  (url) =>
    url.endsWith("company_tickers.json")
      ? Response.json({
          "0": { cik_str: 320_193, ticker: "AAPL", title: "Apple Inc." },
          "1": { cik_str: 789_019, ticker: "MSFT", title: "Microsoft Corp" },
          "2": { cik_str: 1_326_380, ticker: "GME", title: "GameStop Corp." },
          "3": { cik_str: 1_318_605, ticker: "TSLA", title: "Tesla, Inc." },
        })
      : undefined,
  (url) =>
    url.endsWith("/daily-index/2026/QTR4/form.20261208.idx")
      ? new Response(
          indexFile([
            indexRow("10-Q", "MICROSOFT CORP", 789_019, "20261208", "000050"),
            indexRow("4", "APPLE INC.", 320_193, "20261208", "000102"),
            indexRow("8-K", "APPLE INC.", 320_193, "20261208", "000101"),
            indexRow("8-K", "TESLA, INC.", 1_318_605, "20261208", "000077"),
            indexRow("SC 13D", "GAMESTOP CORP.", 1_326_380, "20261208", "000005"),
          ]),
        )
      : undefined,
  (url) =>
    url.endsWith("/daily-index/2026/QTR4/form.20261207.idx")
      ? new Response(
          indexFile([indexRow("424B2", "MICROSOFT CORP", 789_019, "20261207", "000049")]),
        )
      : undefined,
  (url) =>
    url.endsWith("/submissions/CIK0000320193.json")
      ? Response.json(
          submissions([
            {
              form: "8-K",
              accessionNumber: "0000320193-26-000101",
              primaryDocument: "aapl-20261208.htm",
              items: "2.02,9.01",
            },
          ]),
        )
      : undefined,
  (url) =>
    url.endsWith("/submissions/CIK0000789019.json")
      ? Response.json(
          submissions([
            {
              form: "10-Q",
              accessionNumber: "0000789019-26-000050",
              primaryDocument: "msft-20261130.htm",
              items: "",
            },
          ]),
        )
      : undefined,
  (url) =>
    url.endsWith("/320193/000032019326000101/aapl-20261208.htm")
      ? new Response(
          "<html><body><p>Item 2.02 Results of Operations and Financial Condition.</p></body></html>",
        )
      : undefined,
  (url) =>
    url.endsWith("/789019/000078901926000050/msft-20261130.htm")
      ? new Response("<html><body><p>Quarterly report for the period ended.</p></body></html>")
      : undefined,
  (url) =>
    url.includes("apewisdom.io")
      ? Response.json({
          pages: 1,
          results: [
            {
              rank: 1,
              ticker: "GME",
              name: "GameStop",
              mentions: 300,
              upvotes: 900,
              rank_24h_ago: 9,
              mentions_24h_ago: 40,
            },
            { rank: 2, ticker: "TSLA", name: "Tesla", mentions: 200, upvotes: 500 },
            { rank: 4, ticker: "SPY", name: "SPDR S&P 500", mentions: 50, upvotes: 70 },
            { rank: 7, ticker: "AAPL", name: "Apple", mentions: 30, upvotes: 60 },
          ],
        })
      : undefined,
  (url) =>
    url.includes("/v7/finance/quote")
      ? Response.json({
          quoteResponse: {
            result: [
              {
                symbol: "AAPL",
                exchange: "NMS",
                quoteType: "EQUITY",
                regularMarketPrice: 195.5,
                regularMarketVolume: 55_000_000,
                regularMarketTime: 1_796_850_000,
                marketCap: 3_000_000_000_000,
              },
              {
                symbol: "MSFT",
                exchange: "NMS",
                quoteType: "EQUITY",
                regularMarketPrice: 410,
                regularMarketVolume: 22_000_000,
                regularMarketTime: 1_796_850_000,
                marketCap: 3_100_000_000_000,
              },
              {
                symbol: "SPY",
                exchange: "PCX",
                quoteType: "ETF",
                regularMarketPrice: 600,
                regularMarketVolume: 70_000_000,
                regularMarketTime: 1_796_850_000,
              },
            ],
          },
        })
      : undefined,
  (url) =>
    url.includes("/v1/finance/search")
      ? Response.json({
          news:
            new URL(url).searchParams.get("q") === "AAPL"
              ? [
                  {
                    title: "Apple posts quarterly results",
                    link: "https://finance.example.com/apple-results",
                    publisher: "Example Wire",
                    providerPublishTime: 1_796_824_800,
                  },
                ]
              : [],
        })
      : undefined,
];

async function universeFile(dir: string, symbols: readonly string[]): Promise<string> {
  const path = join(dir, "universe.txt");
  await writeFile(path, `# test universe\n${symbols.join("\n")}\n`);
  return path;
}

function universeCommand(path: string, depth: AlphaSearchCommand["depth"] = "brief") {
  return {
    jobType: "alpha-search",
    assetClass: "equity",
    depth,
    universeFile: path,
  } satisfies AlphaSearchCommand;
}

async function readLeadExport(runDir: string): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(join(runDir, "lead-export.json"), "utf8"));
}

describe("alpha-search universe mode", () => {
  test("writes the canonical lead export beside the standard run artifacts", async () => {
    const dir = await tempDir();
    const requestedUrls: string[] = [];
    const result = await runAlphaSearchWorkflow({
      command: universeCommand(
        await universeFile(dir, ["AAPL", "MSFT", "GME", "SPY", "NOPE", "aapl"]),
      ),
      config: config(join(dir, "runs")),
      now: NOW,
      fetchImpl: fakeFetch(canonicalRoutes, requestedUrls),
      retryDelaysMs: [],
    });

    const exported = await readLeadExport(result.artifacts.runDir);
    expect(exported.producer).toEqual({ gitSha: expect.any(String), dirty: expect.any(Boolean) });
    expect(exported.runId).toBe(result.report.runId);
    const normalized: Record<string, unknown> = {
      ...exported,
      runId: FIXTURE_RUN_ID,
      producer: FIXTURE_PRODUCER,
    };
    expect(normalized).toEqual(
      (await fixture("alpha-search-leads.v1.json")) as Record<string, unknown>,
    );
    await expect(readdir(result.artifacts.runDir)).resolves.toEqual(
      expect.arrayContaining(["lead-export.json", "report.json", "trace.json", "analytics.json"]),
    );
    for (const lead of exported.leads as readonly {
      symbol: string;
      events: readonly { id: string; url?: string }[];
    }[]) {
      for (const event of lead.events) {
        expect(event.id.startsWith(`${lead.symbol}:`)).toBe(true);
        expect(event.url === undefined || event.url.startsWith("https://")).toBe(true);
      }
    }
    expect(result.trace.stages).toContain("sec-form-index-scan");
    expect(result.report.extras?.secCandidateCount).toBe(2);
    expect(result.analytics.alphaSearch.validLeadCount).toBe(2);
    expect(result.report.dataGaps).not.toContain(
      "No ApeWisdom-ranked candidates passed Yahoo validation",
    );
    expect(requestedUrls.some((url) => url.includes("browse-edgar"))).toBe(false);
    expect(requestedUrls.some((url) => url.includes("nasdaqlisted"))).toBe(false);
    expect(requestedUrls.some((url) => url.includes("companyfacts"))).toBe(false);
    expect(requestedUrls.filter((url) => url.includes("/daily-index/"))).toEqual([
      "https://www.sec.gov/Archives/edgar/daily-index/2026/QTR4/index.json",
      "https://www.sec.gov/Archives/edgar/daily-index/2026/QTR4/form.20261208.idx",
      "https://www.sec.gov/Archives/edgar/daily-index/2026/QTR4/form.20261207.idx",
    ]);
    const written = await readdir(dir, { recursive: true });
    expect(written.filter((path) => path.includes("news-seen"))).toEqual([]);
  });

  test("the default alpha-search writes no lead export", async () => {
    const dir = await tempDir();
    const result = await runAlphaSearchWorkflow({
      command: { jobType: "alpha-search", assetClass: "equity", depth: "brief" },
      config: config(join(dir, "runs")),
      now: NOW,
      fetchImpl: fakeFetch(canonicalRoutes, []),
      retryDelaysMs: [],
    });
    expect(await readdir(result.artifacts.runDir)).not.toContain("lead-export.json");
  });

  test("500 symbols with latency and SEC 429s finish under the deadline with secIncomplete", async () => {
    const dir = await tempDir();
    const symbols = Array.from({ length: 500 }, (_, index) => `U${String(index)}`);
    const tickers = Object.fromEntries(
      symbols.map((ticker, index) => [
        String(index),
        { cik_str: 1_000_000 + index, ticker, title: `Universe ${ticker}` },
      ]),
    );
    const rows = symbols
      .slice(0, 40)
      .map((ticker, index) =>
        indexRow("8-K", `UNIVERSE ${ticker}`, 1_000_000 + index, "20261208", "000001"),
      );
    const requestedUrls: string[] = [];
    const routes: Route[] = [
      (url) => (url.endsWith("company_tickers.json") ? Response.json(tickers) : undefined),
      (url) => (url.endsWith("QTR4/index.json") ? quarterListing(["20261208"]) : undefined),
      (url) => (url.includes("form.20261208.idx") ? new Response(indexFile(rows)) : undefined),
      (url) =>
        url.includes("data.sec.gov/submissions")
          ? new Response("slow down", { status: 429 })
          : undefined,
      (url) =>
        url.includes("/v7/finance/quote")
          ? Response.json({
              quoteResponse: {
                result: symbols.map((symbol) => ({
                  symbol,
                  exchange: "NMS",
                  quoteType: "EQUITY",
                  regularMarketPrice: 10,
                })),
              },
            })
          : undefined,
      (url) =>
        url.includes("apewisdom.io") ? Response.json({ pages: 1, results: [] }) : undefined,
      (url) => (url.includes("/v1/finance/search") ? Response.json({ news: [] }) : undefined),
    ];
    const inner = fakeFetch(routes, requestedUrls);
    const startedAt = performance.now();

    const result = await runAlphaSearchWorkflow({
      command: universeCommand(await universeFile(dir, symbols)),
      config: config(join(dir, "runs")),
      now: NOW,
      fetchImpl: async (input, init) => {
        await Bun.sleep(25);
        return inner(input, init);
      },
    });

    expect(performance.now() - startedAt).toBeLessThan(UNIVERSE_COLLECTION_DEADLINE_MS);
    const exported = await readLeadExport(result.artifacts.runDir);
    expect(exported.coverage).toEqual({
      secScanned: 500,
      secEligible: 500,
      secIncomplete: true,
      apeWisdomPagesOk: 1,
      apeWisdomPagesRequested: 1,
    });
    expect(requestedUrls.filter((url) => url.includes("data.sec.gov/submissions"))).toHaveLength(1);
    expect(requestedUrls.filter((url) => url.includes("/Archives/edgar/data/"))).toHaveLength(0);
    const leads = exported.leads as readonly { symbol: string; events: readonly unknown[] }[];
    expect(leads).toHaveLength(16);
    expect(leads[0]?.events).toEqual([
      {
        id: "U0:sec:0001000000-26-000001",
        kind: "sec-filing",
        form: "8-K",
        filingDate: "2026-12-08",
        url: "https://www.sec.gov/Archives/edgar/data/1000000/0001000000-26-000001.txt",
      },
    ]);
    expect(exported.rejected).toHaveLength(24);
  });

  test("a SEC 403 on the form index stops the scan", async () => {
    const dir = await tempDir();
    const requestedUrls: string[] = [];
    const result = await runAlphaSearchWorkflow({
      command: universeCommand(await universeFile(dir, ["AAPL", "MSFT"]), "deep"),
      config: config(join(dir, "runs")),
      now: NOW,
      fetchImpl: fakeFetch(
        [
          (url) => (url.includes("daily-index") ? new Response("no", { status: 403 }) : undefined),
          ...canonicalRoutes,
        ],
        requestedUrls,
      ),
      retryDelaysMs: [],
    });
    const exported = await readLeadExport(result.artifacts.runDir);
    expect(exported.coverage).toMatchObject({ secScanned: 0, secEligible: 2, secIncomplete: true });
    expect(exported.invocation).toEqual({ universeSize: 2, lookbackDays: 7, theses: 0 });
    expect(requestedUrls.filter((url) => url.includes("daily-index"))).toHaveLength(2);
    expect(requestedUrls.some((url) => url.includes("data.sec.gov"))).toBe(false);
  });

  test("a SEC 403 on a listed form index stops the scan", async () => {
    const dir = await tempDir();
    const requestedUrls: string[] = [];
    const result = await runAlphaSearchWorkflow({
      command: universeCommand(await universeFile(dir, ["AAPL", "MSFT"]), "deep"),
      config: config(join(dir, "runs")),
      now: NOW,
      fetchImpl: fakeFetch(
        [
          (url) =>
            url.endsWith("QTR4/index.json")
              ? quarterListing(["20261208", "20261207", "20261204", "20261203", "20261202"])
              : undefined,
          (url) =>
            url.endsWith("form.20261207.idx") ? new Response("no", { status: 403 }) : undefined,
          (url) => (url.endsWith(".idx") ? new Response(indexFile([])) : undefined),
          ...canonicalRoutes,
        ],
        requestedUrls,
      ),
      retryDelaysMs: [],
    });
    const exported = await readLeadExport(result.artifacts.runDir);
    expect(exported.coverage).toMatchObject({ secScanned: 0, secEligible: 2, secIncomplete: true });
    expect(
      requestedUrls
        .filter((url) => url.includes("/daily-index/"))
        .map((url) => url.split("daily-index/")[1]),
    ).toEqual([
      "2026/QTR4/index.json",
      "2026/QTR4/form.20261208.idx",
      "2026/QTR4/form.20261207.idx",
    ]);
    expect(requestedUrls.some((url) => url.includes("data.sec.gov"))).toBe(false);
  });

  test("scans only the form indexes SEC has published, newest first", async () => {
    const dir = await tempDir();
    const requestedUrls: string[] = [];
    const listing = await realQtr4Listing();
    const result = await runAlphaSearchWorkflow({
      command: universeCommand(await universeFile(dir, ["AAPL", "MSFT"]), "deep"),
      config: config(join(dir, "runs")),
      now: NOW,
      fetchImpl: fakeFetch(
        [
          (url) => (url.endsWith("QTR4/index.json") ? Response.json(listing) : undefined),
          (url) =>
            /form\.2026120[78]\.idx$/u.test(url) ? new Response("no", { status: 403 }) : undefined,
          (url) =>
            url.endsWith("form.20261204.idx")
              ? new Response(
                  indexFile([indexRow("8-K", "APPLE INC.", 320_193, "20261204", "000101")]),
                )
              : undefined,
          (url) => (url.endsWith(".idx") ? new Response(indexFile([])) : undefined),
          ...canonicalRoutes,
        ],
        requestedUrls,
      ),
      retryDelaysMs: [],
    });
    const exported = await readLeadExport(result.artifacts.runDir);
    expect(exported.coverage).toMatchObject({
      secScanned: 2,
      secEligible: 2,
      secIncomplete: false,
    });
    expect(exported.invocation).toEqual({ universeSize: 2, lookbackDays: 7, theses: 0 });
    expect(
      requestedUrls
        .filter((url) => url.includes("/daily-index/"))
        .map((url) => url.split("daily-index/")[1]),
    ).toEqual([
      "2026/QTR4/index.json",
      "2026/QTR4/form.20261204.idx",
      "2026/QTR4/form.20261203.idx",
      "2026/QTR4/form.20261202.idx",
      "2026/QTR4/form.20261201.idx",
      "2026/QTR4/form.20261130.idx",
    ]);
    expect(result.report.extras?.secCandidateCount).toBe(1);
  });

  test("reads the previous quarter's listing when the current one is short", async () => {
    const dir = await tempDir();
    const requestedUrls: string[] = [];
    await runAlphaSearchWorkflow({
      command: universeCommand(await universeFile(dir, ["AAPL"]), "deep"),
      config: config(join(dir, "runs")),
      now: new Date("2027-01-06T15:00:00.000Z"),
      fetchImpl: fakeFetch(
        [
          (url) =>
            url.endsWith("2027/QTR1/index.json") ? quarterListing(["20270104"]) : undefined,
          (url) =>
            url.endsWith("2026/QTR4/index.json")
              ? quarterListing(["20261229", "20261230", "20261231"])
              : undefined,
          (url) => (url.endsWith(".idx") ? new Response(indexFile([])) : undefined),
          ...canonicalRoutes,
        ],
        requestedUrls,
      ),
      retryDelaysMs: [],
    });
    expect(
      requestedUrls
        .filter((url) => url.includes("/daily-index/"))
        .map((url) => url.split("daily-index/")[1]),
    ).toEqual([
      "2027/QTR1/index.json",
      "2026/QTR4/index.json",
      "2027/QTR1/form.20270104.idx",
      "2026/QTR4/form.20261231.idx",
      "2026/QTR4/form.20261230.idx",
      "2026/QTR4/form.20261229.idx",
    ]);
  });

  test("a 403 on a not-yet-created quarter falls back to the previous quarter", async () => {
    const dir = await tempDir();
    const requestedUrls: string[] = [];
    const result = await runAlphaSearchWorkflow({
      command: universeCommand(await universeFile(dir, ["AAPL"])),
      config: config(join(dir, "runs")),
      now: new Date("2027-01-05T15:00:00.000Z"),
      fetchImpl: fakeFetch(
        [
          (url) =>
            url.endsWith("2027/QTR1/index.json") ? new Response("no", { status: 403 }) : undefined,
          (url) =>
            url.endsWith("2026/QTR4/index.json")
              ? quarterListing(["20261230", "20261231"])
              : undefined,
          (url) => (url.endsWith(".idx") ? new Response(indexFile([])) : undefined),
          ...canonicalRoutes,
        ],
        requestedUrls,
      ),
      retryDelaysMs: [],
    });
    const exported = await readLeadExport(result.artifacts.runDir);
    expect(exported.coverage).toMatchObject({ secScanned: 1, secIncomplete: false });
    expect(
      requestedUrls
        .filter((url) => url.includes("/daily-index/"))
        .map((url) => url.split("daily-index/")[1]),
    ).toEqual(["2027/QTR1/index.json", "2026/QTR4/index.json", "2026/QTR4/form.20261231.idx"]);
  });

  test("the collection deadline cuts slow SEC detail requests short", async () => {
    const dir = await tempDir();
    const deadlineMs = 400;
    const requestedUrls: string[] = [];
    const inner = fakeFetch(canonicalRoutes, requestedUrls);
    const startedAt = performance.now();
    const result = await runAlphaSearchWorkflow({
      command: universeCommand(await universeFile(dir, ["AAPL", "MSFT", "GME", "SPY"])),
      config: config(join(dir, "runs")),
      now: NOW,
      collectionDeadlineMs: deadlineMs,
      fetchImpl: async (input, init) => {
        if (String(input).includes("data.sec.gov")) {
          await new Promise((resolve, reject) => {
            const timer = setTimeout(resolve, 5000);
            init?.signal?.addEventListener("abort", () => {
              clearTimeout(timer);
              reject(init.signal?.reason);
            });
          });
        }
        return inner(input, init);
      },
    });
    expect(performance.now() - startedAt).toBeLessThan(deadlineMs + 1500);
    const exported = await readLeadExport(result.artifacts.runDir);
    expect(exported.coverage).toMatchObject({ secScanned: 3, secIncomplete: true });
    expect(requestedUrls.filter((url) => url.includes("data.sec.gov"))).toHaveLength(0);
  });

  test("parses --universe and rejects a missing value", () => {
    expect(
      parseArgs(["alpha-search", "--asset", "equity", "--universe", "u.txt", "--deep"]),
    ).toEqual({
      jobType: "alpha-search",
      assetClass: "equity",
      depth: "deep",
      universeFile: "u.txt",
    });
    expect(parseArgs(["alpha-search", "--asset", "equity"])).toEqual({
      jobType: "alpha-search",
      assetClass: "equity",
      depth: "brief",
    });
    expect(() => parseArgs(["alpha-search", "--asset", "equity", "--universe"])).toThrow(
      "Expected value after --universe",
    );
  });

  test("reads the universe file and rejects invalid or empty files", async () => {
    const dir = await tempDir();
    const path = join(dir, "u.txt");
    await writeFile(path, "aapl, msft # comment\n\nBRK.B\nAAPL\n");
    await expect(readUniverseFile(path)).resolves.toEqual(["AAPL", "MSFT", "BRK.B"]);
    await writeFile(path, "AAPL\n$(rm)\n");
    await expect(readUniverseFile(path)).rejects.toThrow("invalid symbol");
    await writeFile(path, "# nothing\n");
    await expect(readUniverseFile(path)).rejects.toThrow("Expected 1-");
  });

  test("parses event forms from the daily form index and skips the rest", () => {
    const parsed = parseDailyFormIndex(
      indexFile([
        indexRow("424B2", "BANK 2026-1 TRUST", 1111, "20261208", "000001"),
        indexRow("SC 13D", "SOME HOLDER", 2222, "20261208", "000002"),
        indexRow("8-K/A", "AMENDED CO", 3333, "20261208", "000003"),
        indexRow("S-3", "SHELF CO", 4444, "20261208", "000004"),
      ]),
    );
    expect(parsed.map((filing) => [filing.form, filing.cik])).toEqual([
      ["424B2", "0000001111"],
      ["S-3", "0000004444"],
    ]);
  });

  test("lists published form indexes from the real EDGAR quarter listing", async () => {
    expect(publishedFormIndexDates(await realQtr4Listing())).toEqual([
      "2026-12-04",
      "2026-12-03",
      "2026-12-02",
      "2026-12-01",
      "2026-11-30",
    ]);
    expect(publishedFormIndexDates({ directory: { item: "nope" } })).toEqual([]);
    expect(quarterIndexUrls(new Date("2026-10-01T15:00:00.000Z"))).toEqual([
      "https://www.sec.gov/Archives/edgar/daily-index/2026/QTR4/index.json",
      "https://www.sec.gov/Archives/edgar/daily-index/2026/QTR3/index.json",
    ]);
    expect(quarterIndexUrls(new Date("2027-01-01T03:00:00.000Z"))[0]).toContain("2026/QTR4/");
  });

  test("the lookback window starts yesterday in New York and skips weekends", () => {
    expect(lookbackDates(new Date("2026-12-07T15:00:00.000Z"), 3)).toEqual(["2026-12-04"]);
    expect(lookbackDates(new Date("2026-12-09T03:00:00.000Z"), 3)).toEqual(["2026-12-07"]);
    expect(lookbackDates(NOW, 7)).toHaveLength(5);
  });
});
