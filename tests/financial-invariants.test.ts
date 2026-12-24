import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { deriveFinancialStatements } from "../src/sources/extended-evidence/financial-statements";
import type { FinancialStatementsArtifact } from "../src/sources/extended-evidence/financial-statements-contract";
import {
  financialStatementFacts,
  latestFinancialStatementFact,
} from "../src/sources/extended-evidence/financial-statement-selection";
import { identityTolerance } from "../src/sources/extended-evidence/untagged-financial-table-validation";
import { runFixture, type RunFixtureResult } from "../src/replay/fixture-run";
import {
  assertEarningsReleaseEvidence,
  assertFundamentalHistoryInvariants,
  assertSourceIdClosure,
} from "../src/corpus/financial-invariants";
import {
  assertBalanceSheetFactIdentity,
  assertCompositeFactIntegrity,
  assertFinancialStatementInvariants,
  assertRetainedDurationFactsIdentical,
  balanceSheetIdentityCoverage,
  collectFinancialStatementInvariants,
  financialStatementDurationProjection,
} from "../src/corpus/financial-statement-invariants";
import { subjectFactsFetch } from "./support/run-fixtures/subject-facts";

function financialStatements(result: RunFixtureResult): FinancialStatementsArtifact {
  const artifact = result.deepEquityEvidenceBundle?.derived.financialStatements;
  if (artifact === undefined) {
    throw new Error("Fixture has no financial statements");
  }
  return artifact;
}

function fixtureResult(results: readonly RunFixtureResult[], index: number): RunFixtureResult {
  const result = results.at(index);
  if (result === undefined) {
    throw new Error(`Fixture result ${String(index)} is unavailable`);
  }
  return result;
}

function companyfactsAnnualDuration(value: number, year: number): Record<string, unknown> {
  return {
    val: value,
    form: "10-K",
    fp: "FY",
    filed: `${String(year + 1)}-02-15`,
    start: `${String(year)}-01-01`,
    end: `${String(year)}-12-31`,
    accn: `${String(year + 1)}0215-10-K`,
  };
}

function companyfactsInstant(
  value: number,
  periodEnd: string,
  form: "10-K" | "10-Q",
  fiscalPeriod: string,
  filedAt: string,
): Record<string, unknown> {
  return {
    val: value,
    form,
    fy: Number.parseInt(periodEnd.slice(0, 4), 10),
    fp: fiscalPeriod,
    filed: filedAt,
    end: periodEnd,
    accn: `${filedAt.replaceAll("-", "")}-${form}`,
  };
}

describe("live financial invariant negative controls", () => {
  let results: readonly RunFixtureResult[] = [];

  beforeAll(async () => {
    const fetchImpl = await subjectFactsFetch("equity-nbis-deep", "0001513845");
    results = await Promise.all([
      runFixture("equity-aapl-deep", { llm: "replay" }),
      runFixture("equity-nbis-deep", {
        llm: "replay",
        fetchImpl,
      }),
    ]);
  });

  afterAll(async () => {
    await Promise.all(results.map((result) => result.cleanup()));
  });

  test("A1 fires when a retained duration fact is stripped", () => {
    const result = fixtureResult(results, 0);
    const retained = financialStatementDurationProjection(financialStatements(result));
    expect(retained.length).toBeGreaterThan(0);

    expect(() => assertRetainedDurationFactsIdentical(retained.slice(1), retained)).toThrow(
      /\[A1\]/u,
    );
  });

  test("B9 fires when a margin-change sign is negated", () => {
    const result = fixtureResult(results, 0);
    const history = result.deepEquityEvidenceBundle?.derived.fundamentalHistory;
    const entry = Object.values(history?.series ?? {}).find(
      (series) => series.marginChange !== undefined && series.marginChange.percentagePoints !== 0,
    );
    if (history === undefined || entry?.marginChange === undefined) {
      throw new Error("AAPL deep fixture has no non-zero margin change");
    }
    const injected = {
      ...history,
      series: {
        ...history.series,
        [entry.key]: {
          ...entry,
          marginChange: {
            ...entry.marginChange,
            percentagePoints: -entry.marginChange.percentagePoints,
          },
        },
      },
    };

    expect(() => assertFundamentalHistoryInvariants(injected, undefined, true)).toThrow(
      /\[B9\].*sign disagrees/u,
    );
  });

  test("B12 fires when NBIS FY2022 loses its earlier-basis note or a CAGR spans it", () => {
    const result = fixtureResult(results, 1);
    const statements = financialStatements(result);
    const history = result.deepEquityEvidenceBundle?.derived.fundamentalHistory;
    if (history === undefined) {
      throw new Error("NBIS deep fixture has no fundamental history");
    }
    const { revenue } = history.series;
    expect(() => assertFundamentalHistoryInvariants(history, statements, true)).not.toThrow();

    const stripped = {
      ...history,
      series: {
        ...history.series,
        revenue: {
          ...revenue,
          notes: revenue.notes.filter((note) => !note.startsWith("annual:earlier-basis:")),
        },
      },
    };
    expect(() => assertFundamentalHistoryInvariants(stripped, statements, true)).toThrow(
      /\[B12\] revenue 2022-12-31 lacks the earlier-basis note/u,
    );

    const spanning = {
      ...history,
      series: {
        ...history.series,
        revenue: {
          ...revenue,
          cagr: { percent: 239.8, years: 3, periodStart: "2022-12-31", periodEnd: "2025-12-31" },
        },
      },
    };
    expect(() => assertFundamentalHistoryInvariants(spanning, statements, true)).toThrow(
      /\[B12\] revenue summarizes across an earlier-basis point/u,
    );
  });

  test("A6 fires when total assets move by twice the identity tolerance", () => {
    const artifact = financialStatements(fixtureResult(results, 1));
    const assetsSeries = artifact.statements.balanceSheet.totalAssets;
    const liabilitiesSeries = artifact.statements.balanceSheet.totalLiabilities;
    const equitySeries = artifact.statements.balanceSheet.stockholdersEquity;
    const assetFact = financialStatementFacts(assetsSeries).find((candidate) => {
      const liabilities = financialStatementFacts(liabilitiesSeries).find(
        (fact) => fact.periodEnd === candidate.periodEnd,
      );
      const equity = financialStatementFacts(equitySeries).find(
        (fact) => fact.periodEnd === candidate.periodEnd,
      );
      return (
        liabilities !== undefined &&
        equity !== undefined &&
        Math.abs(candidate.value - liabilities.value - equity.value) <=
          identityTolerance([candidate, liabilities, equity])
      );
    });
    const liabilityFact = financialStatementFacts(liabilitiesSeries).find(
      (fact) => fact.periodEnd === assetFact?.periodEnd,
    );
    const equityFact = financialStatementFacts(equitySeries).find(
      (fact) => fact.periodEnd === assetFact?.periodEnd,
    );
    if (assetFact === undefined || liabilityFact === undefined || equityFact === undefined) {
      throw new Error("NBIS fixture has no passing complete balance-sheet identity period");
    }
    expect(() =>
      assertBalanceSheetFactIdentity(assetFact, liabilityFact, equityFact),
    ).not.toThrow();
    const tolerance = identityTolerance([assetFact, liabilityFact, equityFact]);
    const residual = assetFact.value - liabilityFact.value - equityFact.value;
    const injectedAsset = {
      ...assetFact,
      value: assetFact.value + (Math.sign(residual) || 1) * tolerance * 2,
    };
    expect(() => assertBalanceSheetFactIdentity(injectedAsset, liabilityFact, equityFact)).toThrow(
      /\[A6\]/u,
    );
  });

  test("A6 retains broad identity coverage after structural equity-stack guards", () => {
    const nbis = balanceSheetIdentityCoverage(financialStatements(fixtureResult(results, 1)));

    expect(nbis.completePeriods).toBeGreaterThanOrEqual(3);
    expect(nbis.asserted).toBe(nbis.completePeriods);
    expect(nbis.skipped).toBe(0);
    expect(nbis.failing).toBe(0);
  });

  test("A9 fires when an EV bridge fact leaves the reporting currency", () => {
    const artifact = results
      .map((result) => result.deepEquityEvidenceBundle?.derived.financialStatements)
      .find(
        (candidate) => (candidate?.enterpriseValueBridge?.shortTermInvestments.length ?? 0) > 0,
      );
    const bridge = artifact?.enterpriseValueBridge;
    const [first] = bridge?.shortTermInvestments ?? [];
    if (artifact === undefined || bridge === undefined || first === undefined) {
      throw new Error("No fixture carries short-term investments");
    }
    expect(() => assertFinancialStatementInvariants(artifact)).not.toThrow();
    const injected = {
      ...artifact,
      enterpriseValueBridge: { ...bridge, shortTermInvestments: [{ ...first, currency: "EUR" }] },
    };

    expect(() => assertFinancialStatementInvariants(injected)).toThrow(/\[A9\]/u);
  });

  test("A9 fires on a withheld other-currency fact in an identity list", () => {
    const artifact = results
      .map((result) => result.deepEquityEvidenceBundle?.derived.financialStatements)
      .find((candidate) => (candidate?.enterpriseValueBridge?.assets.length ?? 0) > 0);
    const bridge = artifact?.enterpriseValueBridge;
    const [first] = bridge?.assets ?? [];
    if (artifact === undefined || bridge === undefined || first === undefined) {
      throw new Error("No fixture carries bridge assets");
    }
    const injected = {
      ...artifact,
      enterpriseValueBridge: {
        ...bridge,
        assets: [
          { ...first, currency: "EUR", unit: "EUR", shortTermInvestmentsWithheld: "filed in EUR" },
        ],
      },
    };

    expect(() => assertFinancialStatementInvariants(injected)).toThrow(/\[A9\]/u);
  });

  test("A11 fires when an interim comparative publishes another debt amount, even within rounding", () => {
    const artifact = results
      .map(financialStatements)
      .find((candidate) => candidate.statements.balanceSheet.debt.annual.length > 0);
    const debt = artifact?.statements.balanceSheet.debt;
    const last = debt?.annual.at(-1);
    if (artifact === undefined || debt === undefined || last === undefined) {
      throw new Error("Fixture has no annual debt");
    }
    // CRWV 2024-12-31: the artifact carries no filed decimals, so 7,926.00M vs 7,926.34M stays a disagreement.
    const annual = { ...last, value: 7_926_000_000 };
    const withComparative = (value: number) => ({
      ...artifact,
      statements: {
        ...artifact.statements,
        balanceSheet: {
          ...artifact.statements.balanceSheet,
          debt: {
            ...debt,
            annual: [...debt.annual.slice(0, -1), annual],
            interim: [...debt.interim, { ...annual, periodType: "interim" as const, value }],
          },
        },
      },
    });

    const a11 = (value: number) =>
      collectFinancialStatementInvariants(withComparative(value)).find(
        ({ code }) => code === "A11",
      );
    expect(a11(7_926_000_000)?.failingCount).toBe(0);
    expect(a11(7_926_340_000)).toMatchObject({
      failingCount: 1,
      latestFailingPeriodEnd: last.periodEnd,
    });
  });

  test("A2 fires when a flow fact carries no start", () => {
    const artifact = financialStatements(fixtureResult(results, 0));
    const { revenue } = artifact.statements.incomeStatement;
    const last = revenue.annual.at(-1);
    if (last === undefined) {
      throw new Error("Fixture has no annual revenue");
    }
    const { periodStart: _start, ...startless } = last;
    const injected = {
      ...artifact,
      statements: {
        ...artifact.statements,
        incomeStatement: {
          ...artifact.statements.incomeStatement,
          revenue: {
            ...revenue,
            interim: [
              ...revenue.interim,
              {
                ...startless,
                periodType: "interim" as const,
                periodKey: `instant|${last.periodEnd}`,
              },
            ],
          },
        },
      },
    };

    expect(() => assertFinancialStatementInvariants(injected)).toThrow(
      /revenue interim duration lacks a span of at least 3 months/u,
    );
  });

  test("A10 fires when an alias revenue period is not covered by a structured splice proof", () => {
    const artifact = financialStatements(fixtureResult(results, 0));
    const { revenue } = artifact.statements.incomeStatement;
    const last = revenue.annual.at(-1);
    if (last === undefined) {
      throw new Error("Fixture has no annual revenue");
    }
    expect(() => assertFinancialStatementInvariants(artifact)).not.toThrow();
    const mixed = {
      ...revenue,
      annual: [...revenue.annual.slice(0, -1), { ...last, concept: "SalesRevenueNet" }],
    };
    const withNote = (
      periodEnds: readonly string[],
      selectedEnd = "2000-01-01",
      proof: Record<string, string> = {},
    ) => ({
      ...artifact,
      statements: {
        ...artifact.statements,
        incomeStatement: { ...artifact.statements.incomeStatement, revenue: mixed },
      },
      omissionNotes: [
        ...artifact.omissionNotes,
        {
          code: "revenue-concept-splice" as const,
          seriesKey: "revenue" as const,
          message: "proof",
          revenueSplice: {
            selectedConcept: last.concept,
            selectedEnd,
            aliasConcept: "SalesRevenueNet",
            proofStart: "1999-01-01",
            proofEnd: "1999-12-31",
            proofAccession: "0000000000-00-000000",
            periodEnds,
            ...proof,
          },
        },
      ],
    });
    const { revenueSplice: _, ...unstructured } = withNote([]).omissionNotes.at(-1)!;

    expect(() =>
      assertFinancialStatementInvariants({
        ...withNote([]),
        omissionNotes: [...artifact.omissionNotes, unstructured],
      }),
    ).toThrow(/\[A10\]/u);
    expect(() => assertFinancialStatementInvariants(withNote([]))).toThrow(/\[A10\]/u);
    expect(() =>
      assertFinancialStatementInvariants(withNote([last.periodEnd], last.periodEnd)),
    ).toThrow(/\[A10\]/u);
    expect(() => assertFinancialStatementInvariants(withNote([last.periodEnd]))).not.toThrow();
    for (const proof of [
      { proofAccession: "" },
      { proofStart: "" },
      { proofEnd: "" },
      { proofStart: "1999-12-31", proofEnd: "1999-01-01" },
      { proofEnd: "2000-03-31" },
    ]) {
      expect(() =>
        assertFinancialStatementInvariants(withNote([last.periodEnd], "2000-01-01", proof)),
      ).toThrow(/\[A10\]/u);
    }
  });

  test("C12 fires when a sourceIds entry is rewritten", () => {
    const result = fixtureResult(results, 0);
    const artifact = financialStatements(result);
    const { revenue } = artifact.statements.incomeStatement;
    const [annualFirst] = revenue.annual;
    const [interimFirst] = revenue.interim;
    const first = annualFirst ?? interimFirst;
    if (first === undefined) {
      throw new Error("AAPL deep fixture has no revenue fact");
    }
    const injected = {
      ...artifact,
      statements: {
        ...artifact.statements,
        incomeStatement: {
          ...artifact.statements.incomeStatement,
          revenue: {
            ...revenue,
            [first.periodType]: revenue[first.periodType].map((fact) =>
              fact === first ? { ...fact, sourceIds: ["missing-source"] } : fact,
            ),
          },
        },
      },
    };
    const knownSourceIds = new Set(result.report.sources.map((source) => source.id));

    expect(() => assertSourceIdClosure(injected, knownSourceIds)).toThrow(/\[C12\]/u);
  });
});

describe("composite statement fact integrity", () => {
  test("A8 fires when a composite component value is mutated", () => {
    const artifact = deriveFinancialStatements(
      {
        facts: {
          "us-gaap": {
            Revenues: {
              units: {
                USD: [
                  {
                    val: 100,
                    form: "10-K",
                    fy: 2025,
                    fp: "FY",
                    filed: "2026-02-15",
                    start: "2025-01-01",
                    end: "2025-12-31",
                    accn: "rev-2025",
                  },
                ],
              },
            },
            LongTermDebtCurrent: {
              units: {
                USD: [companyfactsInstant(875_000_000, "2026-06-27", "10-Q", "Q2", "2026-08-06")],
              },
            },
            LongTermDebtNoncurrent: {
              units: {
                USD: [companyfactsInstant(2_351_000_000, "2026-06-27", "10-Q", "Q2", "2026-08-06")],
              },
            },
          },
        },
      },
      {
        symbol: "TEST",
        generatedAt: "2026-08-28T00:00:00.000Z",
        analysisAsOf: "2026-08-28T00:00:00.000Z",
        sourceId: "extended-sec-edgar-test-fundamentals",
      },
    );
    const debtSeries = artifact.statements.balanceSheet.debt;
    const debt = latestFinancialStatementFact([...debtSeries.annual, ...debtSeries.interim]);
    if (debt?.composite === undefined) {
      throw new Error("expected a composite debt fact");
    }
    expect(() => assertCompositeFactIntegrity(artifact)).not.toThrow();
    const [first] = debt.composite.components;
    if (first === undefined) {
      throw new Error("expected composite contributors");
    }
    const tolerance = identityTolerance([
      { value: debt.value, unitScale: debt.unitScale },
      ...debt.composite.components.map((component) => ({
        value: component.value,
        unitScale: debt.unitScale,
      })),
    ]);
    const mutated = {
      ...debt,
      composite: {
        ...debt.composite,
        components: [
          { ...first, value: first.value + tolerance * 2 },
          ...debt.composite.components.slice(1),
        ],
      },
    };
    const injected = {
      ...artifact,
      statements: {
        ...artifact.statements,
        balanceSheet: {
          ...artifact.statements.balanceSheet,
          debt: {
            ...debtSeries,
            [debt.periodType]: debtSeries[debt.periodType].map((fact) =>
              fact === debt ? mutated : fact,
            ),
          },
        },
      },
    };

    expect(() => assertCompositeFactIntegrity(injected)).toThrow(/\[A8\]/u);
  });

  test("A8 accepts a ProfitLoss net income fallback beside parent facts and rejects other derivations", () => {
    const artifact = deriveFinancialStatements(
      {
        facts: {
          "us-gaap": {
            NetIncomeLoss: { units: { USD: [companyfactsAnnualDuration(10, 2024)] } },
            ProfitLoss: {
              units: {
                USD: [companyfactsAnnualDuration(10, 2024), companyfactsAnnualDuration(12, 2025)],
              },
            },
          },
        },
      },
      {
        symbol: "TEST",
        generatedAt: "2026-08-28T00:00:00.000Z",
        analysisAsOf: "2026-08-28T00:00:00.000Z",
        sourceId: "extended-sec-edgar-test-fundamentals",
      },
    );
    const { netIncome } = artifact.statements.incomeStatement;
    expect(() => assertCompositeFactIntegrity(artifact)).not.toThrow();
    const injected = {
      ...artifact,
      statements: {
        ...artifact.statements,
        incomeStatement: {
          ...artifact.statements.incomeStatement,
          netIncome: {
            ...netIncome,
            annual: netIncome.annual.map((fact) =>
              fact.composite === undefined
                ? fact
                : {
                    ...fact,
                    composite: {
                      ...fact.composite,
                      components: fact.composite.components.map((component) => ({
                        ...component,
                        concept: "OperatingIncomeLoss",
                      })),
                    },
                  },
            ),
          },
        },
      },
    };

    expect(() => assertCompositeFactIntegrity(injected)).toThrow(/\[A8\]/u);
  });
});

describe("C15 earnings-release exhibit provenance", () => {
  let result: RunFixtureResult | undefined = undefined;
  const filingDir = "https://www.sec.gov/Archives/edgar/data/320193/000032019326000024";
  const pressRelease = `${filingDir}/a8-kex991q4202609262026.htm`;
  const ex10Row = `<tr><td>3</td><td>EX-10.1</td><td><a href="/Archives/edgar/data/320193/000032019326000024/contract-ex10.htm">contract-ex10.htm</a></td><td>EX-10.1</td><td>1</td></tr>`;

  beforeAll(async () => {
    result = await runFixture("equity-earnings-release-deep", {
      llm: "replay",
      fetchImpl: await subjectFactsFetch("equity-earnings-release-deep", "0000320193"),
    });
  });

  afterAll(async () => {
    await result?.cleanup();
  });

  function citing(url: string, snippet?: string, indexSuffix = ""): RunFixtureResult {
    if (result === undefined) {
      throw new Error("earnings-release fixture is unavailable");
    }
    return {
      ...result,
      report: {
        ...result.report,
        sources: result.report.sources.map((source) =>
          source.url === pressRelease
            ? { ...source, url, ...(snippet === undefined ? {} : { snippet }) }
            : source,
        ),
      },
      collectedSources: {
        ...result.collectedSources,
        rawSnapshots: result.collectedSources.rawSnapshots.map((snapshot) =>
          snapshot.adapter === "sec-filing-index" && typeof snapshot.payload === "string"
            ? { ...snapshot, payload: `${snapshot.payload}${indexSuffix}` }
            : snapshot,
        ),
      },
    };
  }

  test("accepts the EX-99.1 press release its filing index lists", () => {
    expect(() => assertEarningsReleaseEvidence(citing(pressRelease))).not.toThrow();
  });

  test("rejects an EX-10 document carrying results text and the exhibit label", () => {
    expect(() =>
      assertEarningsReleaseEvidence(citing(`${filingDir}/contract-ex10.htm`, undefined, ex10Row)),
    ).toThrow(/\[C15\].*not list as EX-99/u);
  });

  test.each([
    ["an unrelated", "0000320193-26-000099"],
    ["a superstring", "0000320193-26-0000240"],
  ])(
    "ignores a foreign filing index with %s accession listing the same filename as EX-99",
    (_, foreignAccession) => {
      const foreignIndex = {
        id: "foreign-index",
        adapter: "sec-filing-index",
        fetchedAt: "2026-11-03T00:00:00.000Z",
        payload: `<title>EDGAR Filing Documents for ${foreignAccession}</title><a href="/Archives/edgar/data/320193/000032019326000024/aapl-20261102.htm">target</a><tr><td>2</td><td>EX-99.1</td><td><a href="/Archives/edgar/data/320193/000032019326000099/contract-ex10.htm">contract-ex10.htm</a></td><td>EX-99.1</td><td>1</td></tr>`,
      };
      const injected = citing(`${filingDir}/contract-ex10.htm`, undefined, ex10Row);
      expect(() =>
        assertEarningsReleaseEvidence({
          ...injected,
          collectedSources: {
            ...injected.collectedSources,
            rawSnapshots: [...injected.collectedSources.rawSnapshots, foreignIndex],
          },
        }),
      ).toThrow(/\[C15\].*not list as EX-99/u);
    },
  );

  test("rejects the primary 8-K mislabeled as an exhibit", () => {
    expect(() => assertEarningsReleaseEvidence(citing(`${filingDir}/aapl-20261102.htm`))).toThrow(
      /\[C15\].*claims exhibit provenance but cites the primary document/u,
    );
  });

  test("rejects a snippet with no results content", () => {
    expect(() =>
      assertEarningsReleaseEvidence(citing(pressRelease, "Cover page; see Exhibit 99.1.")),
    ).toThrow(/\[C15\].*reports no results content/u);
  });
});
