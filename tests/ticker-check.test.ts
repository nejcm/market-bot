import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCli } from "../src/app";
import { parseArgs } from "../src/cli/args";
import { resetSourceResilienceForTests } from "../src/sources/source-request";
import type { FetchLike } from "../src/sources/types";
import { collectApeWisdomCandidates } from "../src/sources/apewisdom";
import { runTickerCheck, type TickerCheckInput } from "../src/ticker-check/ticker-check";

const NOW = new Date("2026-12-09T15:00:00.000Z");
const FIXTURE_DIR = join(import.meta.dir, "fixtures", "export-contract");
const SYMBOLS = ["AAPL", "MSFT", "SPY", "XYZ"];
const TEST_SEC_USER_AGENT = "market-bot test example@example.com";

const tempDirs: string[] = [];

afterEach(async () => {
  resetSourceResilienceForTests();
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "market-bot-ticker-check-"));
  tempDirs.push(dir);
  return dir;
}

async function fixture(name: string): Promise<unknown> {
  return JSON.parse(await readFile(join(FIXTURE_DIR, name), "utf8"));
}

function submissions(
  rows: readonly {
    form: string;
    filingDate: string;
    accessionNumber: string;
    primaryDocument: string;
    items: string;
  }[],
): unknown {
  return {
    filings: {
      recent: {
        form: rows.map((row) => row.form),
        filingDate: rows.map((row) => row.filingDate),
        accessionNumber: rows.map((row) => row.accessionNumber),
        primaryDocument: rows.map((row) => row.primaryDocument),
        items: rows.map((row) => row.items),
      },
    },
  };
}

const SEC_TICKERS = {
  "0": { cik_str: 320_193, ticker: "AAPL", title: "Apple Inc." },
  "1": { cik_str: 789_019, ticker: "MSFT", title: "Microsoft Corp" },
  "2": { cik_str: 1_234_567, ticker: "XYZ", title: "Example Co" },
};

const RESPONSES: Readonly<Record<string, unknown>> = {
  "/files/company_tickers.json": SEC_TICKERS,
  "/submissions/CIK0000320193.json": submissions([
    {
      form: "8-K",
      filingDate: "2026-12-05",
      accessionNumber: "0000320193-26-000101",
      primaryDocument: "aapl-20261205.htm",
      items: "2.02,9.01",
    },
    {
      form: "10-K",
      filingDate: "2026-10-30",
      accessionNumber: "0000320193-26-000090",
      primaryDocument: "aapl-20260926.htm",
      items: "",
    },
  ]),
  "/submissions/CIK0000789019.json": submissions([
    {
      form: "10-Q",
      filingDate: "2026-10-28",
      accessionNumber: "0000789019-26-000050",
      primaryDocument: "msft-20260930.htm",
      items: "",
    },
  ]),
  "/v7/finance/quote": {
    quoteResponse: {
      result: [
        // 01:00 UTC on Jan 29 is still Jan 28 on the exchange's clock.
        {
          symbol: "AAPL",
          exchangeTimezoneName: "America/New_York",
          earningsTimestamp: 1_801_184_400,
          earningsTimestampStart: 1_801_184_400,
        },
        {
          symbol: "MSFT",
          exchangeTimezoneName: "America/New_York",
          earningsTimestamp: 1_793_392_200,
        },
        { symbol: "SPY", exchangeTimezoneName: "America/New_York" },
      ],
    },
  },
  "/api/v1.0/filter/all-stocks/page/1": {
    pages: 1,
    results: [
      {
        rank: 3,
        ticker: "AAPL",
        name: "Apple",
        mentions: 120,
        upvotes: 400,
        rank_24h_ago: 60,
        mentions_24h_ago: 30,
      },
      { rank: 4, ticker: "TSLA", name: "Tesla", mentions: 90, upvotes: 300 },
    ],
  },
};

function serviceUnavailable(): Response {
  return new Response("down", { status: 503 });
}

interface FakeFetch {
  readonly fetchImpl: FetchLike;
  readonly requests: { readonly url: string; readonly userAgent: string | null }[];
}

function fakeFetch(overrides: Readonly<Record<string, unknown>> = {}): FakeFetch {
  const requests: { url: string; userAgent: string | null }[] = [];
  const responses = { ...RESPONSES, ...overrides };
  const fetchImpl: FetchLike = async (input, init) => {
    const url = String(input);
    requests.push({ url, userAgent: new Headers(init?.headers).get("user-agent") });
    const payload = responses[new URL(url).pathname];
    if (typeof payload === "function") {
      return (payload as () => Response)();
    }
    return payload === undefined
      ? new Response("not found", { status: 404 })
      : Response.json(payload);
  };
  return { fetchImpl, requests };
}

function tickerCheckInput(
  fetchImpl: FetchLike,
  overrides: Partial<TickerCheckInput> = {},
): TickerCheckInput {
  return {
    symbols: SYMBOLS,
    days: 7,
    sourceOptions: {
      equityMoverLimit: 1,
      cryptoMoverLimit: 1,
      newsLimit: 1,
      sourceTimeoutMs: 1000,
      secUserAgent: TEST_SEC_USER_AGENT,
    },
    apeWisdomFilter: "all-stocks",
    apeWisdomPageLimit: 5,
    now: NOW,
    fetchImpl,
    producer: { gitSha: "0000000000000000000000000000000000000000", dirty: false },
    retryDelaysMs: [],
    ...overrides,
  };
}

describe("ticker-check export", () => {
  test("produces the canonical v1 fixture from injected sources", async () => {
    const { fetchImpl, requests } = fakeFetch();
    const result = await runTickerCheck(tickerCheckInput(fetchImpl));

    expect(result).toEqual((await fixture("ticker-check.v1.json")) as typeof result);
    expect(Object.keys(result.symbols)).toEqual(SYMBOLS);
    const secRequests = requests.filter((request) => new URL(request.url).host.endsWith("sec.gov"));
    expect(secRequests.length).toBeGreaterThan(0);
    expect(secRequests.every((request) => request.userAgent === TEST_SEC_USER_AGENT)).toBe(true);
  });

  test("an SEC ticker-map outage makes every SEC status unavailable", async () => {
    const { fetchImpl } = fakeFetch({ "/files/company_tickers.json": undefined });
    const result = await runTickerCheck(tickerCheckInput(fetchImpl));

    expect(Object.values(result.symbols).map((facts) => facts.sec.status)).toEqual([
      "unavailable",
      "unavailable",
      "unavailable",
      "unavailable",
    ]);
  });

  test("a Yahoo quote outage makes every earnings status unavailable", async () => {
    const { fetchImpl } = fakeFetch({ "/v7/finance/quote": undefined });
    const result = await runTickerCheck(tickerCheckInput(fetchImpl));

    expect(Object.values(result.symbols).map((facts) => facts.earnings)).toEqual(
      SYMBOLS.map(() => ({ status: "unavailable", asOf: NOW.toISOString() })),
    );
  });

  test("partial ApeWisdom pages keep found rows ranked and leave the rest unavailable", async () => {
    const { fetchImpl } = fakeFetch({
      "/api/v1.0/filter/all-stocks/page/1": {
        pages: 2,
        results: [{ rank: 3, ticker: "AAPL", name: "Apple", mentions: 120, upvotes: 400 }],
      },
    });
    const result = await runTickerCheck(tickerCheckInput(fetchImpl));

    expect(result.symbols.AAPL?.attention).toEqual({
      status: "ranked",
      asOf: NOW.toISOString(),
      coverage: { pagesRequested: 2, pagesOk: 1 },
      rank: 3,
      mentions: 120,
    });
    expect(result.symbols.MSFT?.attention).toEqual({
      status: "unavailable",
      asOf: NOW.toISOString(),
      coverage: { pagesRequested: 2, pagesOk: 1 },
    });
  });

  test("an ApeWisdom outage makes unlisted symbols unavailable, never unranked", async () => {
    const { fetchImpl } = fakeFetch({ "/api/v1.0/filter/all-stocks/page/1": undefined });
    const result = await runTickerCheck(tickerCheckInput(fetchImpl, { apeWisdomPageLimit: 2 }));

    expect(Object.values(result.symbols).map((facts) => facts.attention.status)).toEqual([
      "unavailable",
      "unavailable",
      "unavailable",
      "unavailable",
    ]);
    expect(result.symbols.AAPL?.attention.coverage).toEqual({ pagesRequested: 2, pagesOk: 0 });
  });
});

function cli(argv: readonly string[], fetchImpl: FetchLike, now = NOW): Promise<string> {
  return runCli(argv, {
    fetchImpl,
    now: () => now,
    createProvider: () => {
      throw new Error("ticker-check must not construct a model provider");
    },
  });
}
describe("ticker-check source edge cases", () => {
  test("ragged submissions columns read as unavailable, not empty", async () => {
    const { fetchImpl } = fakeFetch({
      "/submissions/CIK0000789019.json": {
        filings: { recent: { form: ["10-Q"], filingDate: ["2026-12-08"], accessionNumber: [] } },
      },
    });
    const result = await runTickerCheck(tickerCheckInput(fetchImpl));

    expect(result.symbols.MSFT?.sec).toEqual({
      status: "unavailable",
      asOf: NOW.toISOString(),
      filings: [],
    });
  });

  test("a stale ApeWisdom page never counts toward full coverage", async () => {
    const payload = { pages: 1, results: [] };
    const result = await collectApeWisdomCandidates({
      filter: "all-stocks",
      pageLimit: 1,
      request: {
        fetch: () => Promise.reject(new Error("unexpected base fetch")),
        json: async () => ({
          rawSnapshot: {
            id: "raw-apewisdom-stale",
            adapter: "apewisdom",
            fetchedAt: NOW.toISOString(),
            payload,
            cacheStatus: "stale-fallback",
          },
          payload,
        }),
        text: () => Promise.reject(new Error("unexpected text fetch")),
      },
    });

    expect(result.pageCoverage).toEqual({ pagesRequested: 1, pagesOk: 0 });
  });
});

describe("ticker-check CLI", () => {
  const envKeys = [
    "MARKET_BOT_DATA_DIR",
    "MARKET_BOT_CACHE_DIR",
    "MARKET_BOT_CACHE_DISABLE",
    "MARKET_BOT_NEWS_SEEN_PATH",
    "MARKET_BOT_SEC_USER_AGENT",
    "MARKET_BOT_APEWISDOM_FILTER",
    "MARKET_BOT_APEWISDOM_BRIEF_PAGE_LIMIT",
  ] as const;
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

  afterEach(() => {
    for (const key of envKeys) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
  });

  async function useScratchDataRoot(): Promise<string> {
    const root = await tempDir();
    for (const key of envKeys) {
      delete process.env[key];
    }
    process.env.MARKET_BOT_DATA_DIR = join(root, "runs");
    process.env.MARKET_BOT_CACHE_DIR = join(root, "cache");
    process.env.MARKET_BOT_SEC_USER_AGENT = TEST_SEC_USER_AGENT;
    return root;
  }

  test("prints the export as JSON and writes only the source cache", async () => {
    const root = await useScratchDataRoot();
    const { fetchImpl } = fakeFetch();
    const output = await cli(
      ["ticker-check", "--symbols", "aapl,MSFT,spy,XYZ,aapl", "--days", "7"],
      fetchImpl,
    );
    const parsed = JSON.parse(output);

    expect(parsed).toEqual({
      ...((await fixture("ticker-check.v1.json")) as Record<string, unknown>),
      producer: { gitSha: expect.any(String), dirty: expect.any(Boolean) },
    });
    expect(await readdir(root)).toEqual(["cache"]);
  });

  test("a stale cache fallback is reported unavailable, never ok", async () => {
    await useScratchDataRoot();
    await cli(["ticker-check", "--symbols", "AAPL,MSFT"], fakeFetch().fetchImpl);
    resetSourceResilienceForTests();
    const { fetchImpl } = fakeFetch({
      "/submissions/CIK0000320193.json": undefined,
      "/submissions/CIK0000789019.json": undefined,
      "/v7/finance/quote": undefined,
      "/api/v1.0/filter/all-stocks/page/1": undefined,
    });
    const nextDay = new Date("2026-12-10T15:00:00.000Z");
    const parsed = JSON.parse(
      await cli(["ticker-check", "--symbols", "AAPL,MSFT"], fetchImpl, nextDay),
    );

    for (const symbol of ["AAPL", "MSFT"]) {
      expect(parsed.symbols[symbol].sec.status).toBe("unavailable");
      expect(parsed.symbols[symbol].earnings.status).toBe("unavailable");
      expect(parsed.symbols[symbol].attention.status).toBe("unavailable");
    }
  });

  test("SEC and Yahoo are tried once and ApeWisdom twice, so a dead host cannot outlast the caller's deadline", async () => {
    await useScratchDataRoot();
    process.env.MARKET_BOT_CACHE_DISABLE = "1";
    const { fetchImpl, requests } = fakeFetch({
      "/files/company_tickers.json": serviceUnavailable,
      "/v7/finance/quote": serviceUnavailable,
      "/api/v1.0/filter/all-stocks/page/1": serviceUnavailable,
    });
    const parsed = JSON.parse(await cli(["ticker-check", "--symbols", "AAPL"], fetchImpl));

    expect(parsed.symbols.AAPL.sec.status).toBe("unavailable");
    expect(parsed.symbols.AAPL.earnings.status).toBe("unavailable");
    expect(parsed.symbols.AAPL.attention.status).toBe("unavailable");
    expect(requests.filter((request) => request.url.includes("company_tickers"))).toHaveLength(1);
    expect(requests.filter((request) => request.url.includes("/v7/finance/quote"))).toHaveLength(1);
    expect(requests.filter((request) => request.url.endsWith("/page/1"))).toHaveLength(2);
  });

  test("one transient ApeWisdom failure is retried, so attention stays available", async () => {
    await useScratchDataRoot();
    process.env.MARKET_BOT_CACHE_DISABLE = "1";
    let failed = false;
    const { fetchImpl } = fakeFetch({
      "/api/v1.0/filter/all-stocks/page/1": () => {
        if (failed) {
          return Response.json(RESPONSES["/api/v1.0/filter/all-stocks/page/1"]);
        }
        failed = true;
        return serviceUnavailable();
      },
    });
    const parsed = JSON.parse(await cli(["ticker-check", "--symbols", "AAPL"], fetchImpl));

    expect(parsed.symbols.AAPL.attention.status).toBe("ranked");
  });

  test.each([
    [["ticker-check"]],
    [["ticker-check", "--symbols"]],
    [["ticker-check", "--symbols", "AAPL,"]],
    [["ticker-check", "--symbols", "AAPL", "--days", "0"]],
    [["ticker-check", "--symbols", "AAPL", "--days", "31"]],
    [["ticker-check", "--symbols", "AAPL", "--days", "1.5"]],
    [["ticker-check", "--symbols", "AAPL", "--deep"]],
    [["ticker-check", "AAPL"]],
    [
      [
        "ticker-check",
        "--symbols",
        Array.from({ length: 51 }, (_, i) => `S${String(i)}`).join(","),
      ],
    ],
  ])("rejects bad args %j", async (argv) => {
    expect(() => parseArgs(argv)).toThrow();
    await expect(cli(argv, fakeFetch().fetchImpl)).rejects.toThrow();
  });

  test("normalizes and dedupes symbols with a 7-day default window", () => {
    expect(parseArgs(["ticker-check", "--symbols", "aapl, msft,AAPL"])).toEqual({
      jobType: "ticker-check",
      symbols: ["AAPL", "MSFT"],
      days: 7,
    });
  });
});
