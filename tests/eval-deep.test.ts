import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "../src/cli/args";
import { loadStagePrompt } from "../src/research/prompt-loader";
import { resolveConfig } from "../src/config";
import { loadRunArtifact } from "../src/run-artifacts";
import type { ModelProvider, ModelRequest } from "../src/model/types";
import { createLiveFixtureConfig, loadFixture, runFixture } from "../src/replay/fixture-run";
import { countCassetteMisses, makeReplayFetch } from "../src/replay/data-cassette";
import { llmCassetteKey, makeReplayProvider, type LiveStage } from "../src/replay/llm-cassette";
import { evalSampleDir, liveTokenEstimate, runEvalSample } from "../src/replay/eval-run";
import {
  extractSampleMetrics,
  formatEvalCompare,
  readEvalSummary,
  writeEvalSummary,
} from "../src/replay/eval-summary";
import { approvalSubsetEstimate } from "../src/replay/replay-synthesis";
import {
  formatStageDeletionStatistics,
  readStageDeletionInput,
  stageDeletionStatistics,
} from "../src/replay/eval-decision";
import {
  calibrateJudge,
  overheadDisclosure,
  readJudgeTelemetry,
} from "../src/replay/judge-telemetry";
import { subjectFactsFetch } from "./support/run-fixtures/subject-facts";

const FIXTURE = "equity-web-fallback-deep";
const roots: string[] = [];

async function tempRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "market-bot-eval-"));
  roots.push(root);
  return root;
}

// Runs with sentinel ambient index settings and asserts both come back unchanged.
async function withAmbientIndexEnv<T>(run: () => Promise<T>): Promise<T> {
  const saved = [process.env.MARKET_BOT_INDEX_DISABLE, process.env.MARKET_BOT_INDEX_DB_PATH];
  process.env.MARKET_BOT_INDEX_DISABLE = "0";
  process.env.MARKET_BOT_INDEX_DB_PATH = "/ambient/index.sqlite";
  try {
    const result = await run();
    expect(process.env.MARKET_BOT_INDEX_DISABLE).toBe("0");
    expect(process.env.MARKET_BOT_INDEX_DB_PATH).toBe("/ambient/index.sqlite");
    return result;
  } finally {
    for (const [name, value] of [
      ["MARKET_BOT_INDEX_DISABLE", saved[0]],
      ["MARKET_BOT_INDEX_DB_PATH", saved[1]],
    ] as const) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
}

// Every final-synthesis call returns the first recorded report with its summary replaced.
async function summaryOverrideProvider(summary: string): Promise<ModelProvider> {
  const { llmCassette } = await loadFixture(FIXTURE);
  const replay = makeReplayProvider(llmCassette);
  const [report] = llmCassette.entries["final-synthesis|fixture-synthesis"] ?? [];
  return {
    name: replay.name,
    generate: (request) =>
      llmCassetteKey(request).startsWith("final-synthesis|") && report !== undefined
        ? Promise.resolve({
            ...report,
            content: JSON.stringify({ ...JSON.parse(report.content), summary }),
          })
        : replay.generate(request),
  };
}

function repairStage(repromptReason: unknown) {
  return {
    stage: "final-synthesis",
    content: "{}",
    tokenEstimate: 1,
    attempt: 2,
    repromptReason,
  };
}

afterAll(async () => {
  await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

describe("frozen-input eval paths", () => {
  test("nests every sample under root/label/fixture/sample and rejects escaping segments", () => {
    expect(evalSampleDir("/evals", "base", FIXTURE, "1")).toBe(`/evals/base/${FIXTURE}/1`);
    for (const segment of ["..", ".", "", "a/b", "../runs", ".hidden"]) {
      expect(() => evalSampleDir("/evals", segment, FIXTURE, "1")).toThrow("Eval path segment");
      expect(() => evalSampleDir("/evals", "base", FIXTURE, segment)).toThrow("Eval path segment");
    }
  });
});

describe("frozen-input eval state paths", () => {
  test("every configured state path of a live sample resolves inside the sample dir", async () => {
    const { meta } = await loadFixture(FIXTURE);
    const sampleDir = evalSampleDir("/evals", "base", FIXTURE, "1");
    const ambient = resolveConfig(
      {
        MARKET_BOT_PROVIDER: "openai",
        MARKET_BOT_DATA_DIR: "/real/runs",
        MARKET_BOT_CACHE_DIR: "/real/cache",
        MARKET_BOT_NEWS_SEEN_PATH: "/real/news-seen.json",
        MARKET_BOT_PEER_UNIVERSE_LEARNED_PATH: "/real/peers.json",
        MARKET_BOT_INDEX_DB_PATH: "/real/index.sqlite",
      },
      { validateAlphaSearchOptions: false },
    );
    const config = createLiveFixtureConfig(meta, join(sampleDir, "runs"), ambient);
    const paths = [
      config.dataDir,
      config.sourceOptions.cacheDir,
      config.sourceOptions.newsSeenPath,
      config.sourceOptions.peerUniverseLearnedPath,
      config.indexOptions?.dbPath,
    ];
    for (const path of paths) {
      expect(path?.startsWith(`${sampleDir}/`)).toBe(true);
    }
  });
});

describe("cassette miss counting", () => {
  test("records miss keys and rethrows the same error; other errors are not counted", async () => {
    const miss = new Error("Fixture data cassette miss: GET  https://example.test/a");
    const other = new Error("socket hang up");
    const keys: string[] = [];
    const missing = countCassetteMisses(() => Promise.reject(miss), keys);
    const failing = countCassetteMisses(() => Promise.reject(other), keys);
    await expect(missing("https://example.test/a")).rejects.toBe(miss);
    await expect(failing("https://example.test/b")).rejects.toBe(other);
    expect(keys).toEqual(["GET  https://example.test/a"]);
  });
});

function stageRequest(stage: string, model: string): Parameters<ModelProvider["generate"]>[0] {
  return {
    model,
    messages: [{ role: "user", content: JSON.stringify({ stage, priorStages: [] }) }],
  };
}

describe("final-synthesis-only live provider", () => {
  test("replays upstream stages by stage, routes final synthesis live, and throws on misses", async () => {
    const liveModels: string[] = [];
    const provider = makeReplayProvider(
      { entries: { "critique|recorded-quick": [{ content: '{"recorded":1}', tokenEstimate: 5 }] } },
      {
        name: "stub",
        generate: async (request) => {
          liveModels.push(request.model);
          return { content: '{"live":1}', tokenEstimate: 7 };
        },
      },
    );

    const recorded = await provider.generate(stageRequest("critique", "live-quick"));
    expect(recorded.content).toBe('{"recorded":1}');
    const live = await provider.generate(stageRequest("final-synthesis", "live-sol"));
    expect(live.content).toBe('{"live":1}');
    expect(liveModels).toEqual(["live-sol"]);
    await expect(provider.generate(stageRequest("critique", "live-quick"))).rejects.toThrow(
      "LLM cassette miss for critique|recorded-quick call 2",
    );
    await expect(provider.generate(stageRequest("web-gather", "live-quick"))).rejects.toThrow(
      "LLM cassette has 0 recorded models for stage web-gather",
    );
  });

  test("throws instead of sending a live prompt it cannot freeze", async () => {
    const provider = makeReplayProvider(
      { entries: {} },
      {
        name: "stub",
        generate: () => Promise.reject(new Error("live provider must not be called")),
      },
    );
    const unfrozen = {
      model: "live-sol",
      messages: [{ role: "user" as const, content: JSON.stringify({ stage: "final-synthesis" }) }],
    };
    await expect(provider.generate(unfrozen)).rejects.toThrow(
      "final-synthesis prompt has no priorStages array to freeze",
    );
  });

  test("records a failed sample and restores index settings when the live provider cannot be built", async () => {
    const root = await tempRoot();
    const savedProvider = process.env.MARKET_BOT_PROVIDER;
    process.env.MARKET_BOT_PROVIDER = "unsupported-eval-test";
    try {
      const sample = await withAmbientIndexEnv(() =>
        runEvalSample({
          root,
          label: "no-provider",
          fixture: "equity-depository-deep",
          sample: "1",
          llm: "live",
          liveStages: "final-synthesis",
        }),
      );
      expect(sample.status).toBe("threw");
      expect(sample.error).toContain("Unsupported provider: unsupported-eval-test");
      expect(existsSync(join(sample.sampleDir, "eval-sample.json"))).toBe(true);
    } finally {
      if (savedProvider === undefined) {
        delete process.env.MARKET_BOT_PROVIDER;
      } else {
        process.env.MARKET_BOT_PROVIDER = savedProvider;
      }
    }
  });

  test("runs recorded fixtures with only final synthesis live and identical prompts per sample", async () => {
    const root = await tempRoot();
    for (const fixtureName of ["equity-depository-deep", "equity-earnings-release-deep"]) {
      // eslint-disable-next-line no-await-in-loop -- fixtures share process env
      const fixture = await loadFixture(fixtureName);
      const firstPrompts: string[] = [];
      for (const sample of ["1", "2"]) {
        const replay = makeReplayProvider(fixture.llmCassette);
        const liveRequests: ModelRequest[] = [];
        // eslint-disable-next-line no-await-in-loop -- samples share process env
        const result = await runEvalSample({
          root,
          label: "live-stage",
          fixture: fixtureName,
          sample,
          llm: "replay",
          liveStages: "final-synthesis",
          provider: {
            name: "stub",
            generate: (request) => {
              liveRequests.push(request);
              return replay.generate(request);
            },
          },
        });
        expect(result.status).toBe("completed");
        expect(result.modelCalls.live).toBe(liveRequests.length);
        expect(result.modelCalls.replayed).toBe(
          fixtureName === "equity-earnings-release-deep" ? 6 : 5,
        );
        expect(result.modelReplayMisses.count).toBe(0);
        expect(liveRequests.length).toBeGreaterThan(0);
        expect(
          liveRequests.every((request) => llmCassetteKey(request).startsWith("final-synthesis|")),
        ).toBe(true);
        const user = liveRequests[0]!.messages.findLast(({ role }) => role === "user")!.content;
        expect(user).toBe(JSON.stringify(JSON.parse(user)));
        firstPrompts.push(
          liveRequests[0]?.messages.map((message) => message.content).join("\n") ?? "",
        );
      }
      expect(firstPrompts[1]).toBe(firstPrompts[0]);
      expect(firstPrompts[0]).toContain('"durationMs":0');

      // eslint-disable-next-line no-await-in-loop -- sequential with the runs above
      const estimate = await liveTokenEstimate(fixtureName, "final-synthesis");
      const perCall = Math.max(
        50_000,
        ...(fixture.llmCassette.entries["final-synthesis|gpt-6-luna"] ?? []).map(
          (entry) => entry.tokenEstimate,
        ),
      );
      expect(estimate.boundedCalls).toBe(7);
      expect(estimate.observedCalls).toBe(1);
      expect(estimate.maxInputTokens).toBeGreaterThan(1000);
      expect(estimate.perRun).toBeGreaterThanOrEqual(7 * perCall * 1.25);
      expect(estimate.expectedPerRun).toBeGreaterThan(estimate.maxInputTokens!);
      expect(estimate.expectedPerRun).toBeLessThan(estimate.perRun);
    }
    const synthetic = await liveTokenEstimate("equity-web-fallback-deep", "final-synthesis");
    expect(synthetic.perRun).toBeGreaterThanOrEqual(437_500);
    expect(synthetic.expectedPerRun).toBeLessThan(synthetic.perRun);
  }, 60_000);

  test("fails the run without a live call when an upstream stage swallows a replay miss", async () => {
    const root = await tempRoot();
    const fixture = await loadFixture("equity-earnings-release-deep");
    const { "web-subject-profile|gpt-6-luna": missing, ...entries } = fixture.llmCassette.entries;
    expect(missing).toBeDefined();
    let liveCalls = 0;
    await expect(
      runFixture("equity-earnings-release-deep", {
        llm: "replay",
        dataDir: join(root, "runs"),
        keepDataDir: true,
        fetchImpl: await subjectFactsFetch("equity-earnings-release-deep", "0000320193"),
        provider: makeReplayProvider(
          { entries },
          {
            name: "stub",
            generate: () => {
              liveCalls += 1;
              return Promise.reject(new Error("live provider must not be called"));
            },
          },
        ),
      }),
    ).rejects.toThrow("Refusing live final-synthesis after upstream replay failure");
    expect(liveCalls).toBe(0);
  });
});

describe("selected-stage evaluation", () => {
  test.each([
    "specialist-analysis",
    "instrument-evidence-analysis",
    "critique",
    "web-gather",
    "web-subject-profile",
  ] as const)(
    "uses the current %s prompt, replays every other stage, and labels frozen downstream reasoning",
    async (stage) => {
      const root = await tempRoot();
      const fixture = await loadFixture(FIXTURE);
      const replay = makeReplayProvider(fixture.llmCassette);
      const requests: ModelRequest[] = [];
      const sample = await runEvalSample({
        root,
        label: stage,
        fixture: FIXTURE,
        sample: "1",
        llm: "replay",
        liveStages: stage,
        provider: {
          name: "fake-live",
          generate: async (request) => {
            requests.push(request);
            const response = await replay.generate(request);
            return {
              ...response,
              ...(stage === "critique"
                ? {
                    content: JSON.stringify({
                      ...JSON.parse(response.content),
                      selectedStageMarker: "changed critique",
                    }),
                  }
                : {}),
              tokenEstimate: 1234,
            };
          },
        },
      });
      expect(sample.status).toBe("completed");
      expect(requests).toHaveLength(1);
      const request = requests[0]!;
      expect(llmCassetteKey(request)).toBe(`${stage}|fixture-quick`);
      const command = parseArgs(fixture.meta.argv);
      if (command.jobType !== "equity") {
        throw new Error("Expected equity fixture");
      }
      const loaded = await loadStagePrompt(stage, command);
      const prompt = JSON.parse(request.messages.findLast(({ role }) => role === "user")!.content);
      expect(request.messages.find(({ role }) => role === "system")!.content).toContain(
        loaded.system,
      );
      expect(prompt.instruction).toContain(loaded.instruction);
      expect(prompt.stageGoal).toBe(loaded.goal);
      expect(sample.modelCalls).toEqual({ replayed: 6, live: 1 });
      expect(sample.tokens.live).toBe(1234);
      if (stage === "critique") {
        const stages = JSON.parse(await readFile(join(sample.runDir!, "stages.json"), "utf8")) as {
          stage: string;
          content: string;
        }[];
        expect(stages.find((entry) => entry.stage === stage)?.content).toContain(
          "changed critique",
        );
        const synthesis = JSON.parse(
          stages.find((entry) => entry.stage === "final-synthesis")!.content,
        );
        const recorded = JSON.parse(
          fixture.llmCassette.entries["final-synthesis|fixture-synthesis"]![0]!.content,
        );
        expect(synthesis.summary).toBe(recorded.summary);
        expect(synthesis.selectedStageMarker).toBeUndefined();
      }
      const consumed = Object.entries(sample.responseUsage!.consumedResponses);
      expect(consumed.every(([key]) => !key.startsWith(`${stage}|`))).toBe(true);
      expect(consumed.reduce((sum, [, count]) => sum + count, 0)).toBe(6);
      expect(sample.evaluation).toEqual({
        liveStage: stage,
        downstreamReasoning: "recorded",
        sourceRequests: "cassette-only",
      });
      const persisted = JSON.parse(
        await readFile(join(sample.sampleDir, "eval-sample.json"), "utf8"),
      );
      expect(persisted.evaluation).toEqual(sample.evaluation);
      expect(persisted.tokens).toEqual(sample.tokens);
      const metrics = await extractSampleMetrics(FIXTURE, "1", sample.sampleDir);
      expect(metrics.metrics["modelTokens.live"]).toBe(1234);
      expect(metrics.metrics["modelTokens.replayed"]).toBe(sample.tokens.replayed);
      const summary = await writeEvalSummary(root, stage);
      expect(summary.samples[0]?.evaluation).toEqual(sample.evaluation);
      expect(formatEvalCompare(summary, summary)).toContain("other model reasoning stays recorded");
    },
  );

  test("a conditional selected stage with no invocations is not exercised", async () => {
    const root = await tempRoot();
    const sample = await runEvalSample({
      root,
      label: "off",
      fixture: "equity-aapl-brief",
      sample: "1",
      llm: "replay",
      liveStages: "web-gather",
      provider: {
        name: "fake-live",
        generate: async () => {
          throw new Error("disabled stage called");
        },
      },
    });
    expect(sample.status).toBe("not-exercised");
    expect(sample.modelCalls).toEqual({ replayed: 3, live: 0 });
    expect(sample.tokens.live).toBe(0);
    expect(sample.evaluation?.liveStage).toBe("web-gather");
  });

  test("rejects unsupported or multiple stages before any provider or output is created", async () => {
    const root = await tempRoot();
    for (const stage of ["unknown", "peer-universe-proposal", "critique,final-synthesis", ""]) {
      await expect(
        runEvalSample({
          root,
          label: "invalid",
          fixture: "does-not-exist",
          sample: "1",
          llm: "live",
          liveStages: stage as LiveStage,
        }),
      ).rejects.toThrow("Select exactly one supported live stage");
    }
    expect(existsSync(join(root, "invalid"))).toBe(false);
    await expect(
      runEvalSample({
        root,
        label: "offline",
        fixture: "equity-aapl-brief",
        sample: "1",
        llm: "replay",
        liveStages: "critique",
      }),
    ).rejects.toThrow("requires an injected provider");
    expect(existsSync(join(root, "offline"))).toBe(false);
  });

  test("an adaptive Web Gather source miss invalidates the sample and prevents subsequent calls", async () => {
    const root = await tempRoot();
    const fixture = await loadFixture(FIXTURE);
    const recordedFetch = makeReplayFetch(fixture.dataCassette, fixture.dir);
    let calls = 0;
    let missed = false;
    let callsAfterMiss = 0;
    const sample = await runEvalSample({
      root,
      label: "adaptive",
      fixture: FIXTURE,
      sample: "1",
      llm: "replay",
      liveStages: "web-gather",
      fetchImpl: async (input, init) => {
        try {
          return await recordedFetch(input, init);
        } catch (error) {
          missed = true;
          throw error;
        }
      },
      provider: {
        name: "fake-live",
        generate: async () => {
          calls += 1;
          if (missed) {
            callsAfterMiss += 1;
          }
          return {
            content: JSON.stringify({
              requests: [
                {
                  tool: "web_search",
                  args: {
                    query: "AAPL previously unseen operating evidence",
                    searchType: "background",
                  },
                  rationale: "Resolve AAPL business evidence",
                },
              ],
            }),
            tokenEstimate: 123,
          };
        },
      },
    });
    expect(calls).toBe(1);
    expect(callsAfterMiss).toBe(0);
    expect(missed).toBe(true);
    expect(sample.status).toBe("incomplete");
    expect(sample.cassetteMisses.count).toBeGreaterThan(0);
    expect(sample.modelCalls).toEqual({ live: 1, replayed: 0 });
    expect(sample.error).toContain("Refusing model call after HTTP replay failure");
  });

  test("stage estimates measure current prompt input offline and reserve phase attempts with headroom", async () => {
    const fixture = await loadFixture(FIXTURE);
    const replay = makeReplayProvider(fixture.llmCassette);
    const root = await tempRoot();
    let inputTokens = 0;
    const sample = await runEvalSample({
      root,
      label: "measure",
      fixture: FIXTURE,
      sample: "1",
      llm: "replay",
      liveStages: "critique",
      provider: {
        ...replay,
        generate: (request) => {
          if (llmCassetteKey(request).startsWith("critique|")) {
            inputTokens = Math.ceil(
              request.messages.reduce((sum, message) => sum + message.content.length, 0) / 4,
            );
          }
          return replay.generate(request);
        },
      },
    });
    expect(sample.status).toBe("completed");
    const estimate = await withAmbientIndexEnv(() => liveTokenEstimate(FIXTURE, "critique"));
    expect(estimate.maxInputTokens).toBe(inputTokens);
    expect(estimate.observedCalls).toBe(1);
    expect(estimate.boundedCalls).toBe(1);
    expect(estimate.perRun).toBeGreaterThanOrEqual(62_500);
    const critiqueEntry = fixture.llmCassette.entries["critique|fixture-quick"]![0]!;
    expect(estimate.expectedPerRun).toBe(
      Math.max(
        critiqueEntry.tokenEstimate,
        inputTokens + Math.ceil(critiqueEntry.content.length / 4),
      ),
    );
    expect(estimate.recorded).toBe(
      fixture.llmCassette.entries["critique|fixture-quick"]![0]!.tokenEstimate,
    );
    const off = await liveTokenEstimate("equity-aapl-brief", "web-gather");
    expect(off.observedCalls).toBe(0);
    expect(off.perRun).toBe(0);
    expect(off.expectedPerRun).toBe(0);
    await expect(
      liveTokenEstimate("does-not-exist", "critique,final-synthesis" as LiveStage),
    ).rejects.toThrow("Select exactly one supported live stage");
  });
});

describe("frozen-input eval replay", () => {
  test("isolates state, refuses overwrite, replays recorded source failures, and compares labels", async () => {
    const root = await tempRoot();
    const fixture = await loadFixture(FIXTURE);
    const replayProvider = makeReplayProvider(fixture.llmCassette);
    const observedEnv: (string | undefined)[][] = [];
    const base = await withAmbientIndexEnv(() =>
      runEvalSample({
        root,
        label: "base",
        fixture: FIXTURE,
        sample: "1",
        llm: "replay",
        provider: {
          name: replayProvider.name,
          generate: (request) => {
            observedEnv.push([
              process.env.MARKET_BOT_INDEX_DISABLE,
              process.env.MARKET_BOT_INDEX_DB_PATH,
            ]);
            return replayProvider.generate(request);
          },
        },
      }),
    );
    expect(observedEnv.length).toBeGreaterThan(0);
    expect(observedEnv.every(([disable, dbPath]) => disable === "1" && dbPath === undefined)).toBe(
      true,
    );
    expect(base.status).toBe("completed");
    expect(base.cassetteMisses).toEqual({ count: 0, keys: [] });
    expect(base.runDir?.startsWith(join(root, "base", FIXTURE, "1", "runs"))).toBe(true);
    for (const state of ["calibration", "cache", "news-seen.json"]) {
      expect(existsSync(join(base.sampleDir, state))).toBe(true);
    }
    await expect(
      runEvalSample({ root, label: "base", fixture: FIXTURE, sample: "1", llm: "replay" }),
    ).rejects.toThrow("EEXIST");

    const newsKey = Object.keys(fixture.dataCassette.entries).find((key) =>
      key.includes("finnhub.io/api/v1/company-news"),
    );
    expect(newsKey).toBeDefined();
    const unavailableNews = makeReplayFetch(
      {
        entries: {
          ...fixture.dataCassette.entries,
          [newsKey!]: {
            status: 403,
            headers: { "content-type": "application/json" },
            body: '{"error":"Forbidden"}',
          },
        },
      },
      fixture.dir,
    );
    const next = await runEvalSample({
      root,
      label: "next",
      fixture: FIXTURE,
      sample: "1",
      llm: "replay",
      fetchImpl: unavailableNews,
    });
    expect(next.status).toBe("completed");
    expect(next.cassetteMisses).toEqual({ count: 0, keys: [] });
    const { artifact } = await loadRunArtifact(next.runDir!);
    expect(artifact?.sourceGaps).toContainEqual(
      expect.objectContaining({
        source: "finnhub-news",
        cause: "fetch-failed",
        message: expect.stringContaining("403"),
      }),
    );

    const metrics = await extractSampleMetrics(FIXTURE, "1", next.sampleDir);
    expect(metrics.metrics.cassetteMisses).toBe(0);
    expect(metrics.metrics["sourceGaps.fetch-failed"]).toBeGreaterThan(0);
    expect(metrics.metrics["status.completed"]).toBe(1);
    expect(metrics.metrics["tokens.total"]).toBeGreaterThan(0);
    // The fixture cassette predates usage capture, so no per-stage usage metric is fabricated.
    expect(Object.keys(metrics.metrics).filter((key) => key.endsWith("Tokens"))).toEqual([]);
    expect(metrics.metrics["predictions.count"]).toBeGreaterThanOrEqual(0);
    expect(metrics.metrics["citations.coverage"]).toBeGreaterThan(0);

    await writeEvalSummary(root, "base");
    await writeEvalSummary(root, "next");
    const written = JSON.parse(await readFile(join(root, "next", "summary.json"), "utf8"));
    expect(written.samples).toHaveLength(1);
    const compare = formatEvalCompare(
      await readEvalSummary(root, "base"),
      await readEvalSummary(root, "next"),
    );
    expect(compare).toContain("| fixture | metric | base mean [range] | next mean [range] |");
    expect(compare).toContain(`| ${FIXTURE} | cassetteMisses | 0 [0–0] | 0 [0–0] |`);
    expect(compare).toMatch(/\| tokens\.total \| \d+ \[\d+–\d+\] \|/u);
  });

  test("offline defaults cannot touch ambient network or live models and report response usage", async () => {
    const root = await tempRoot();
    const savedFetch = globalThis.fetch;
    const savedProvider = process.env.MARKET_BOT_PROVIDER;
    let networkCalls = 0;
    const rejectNetwork = () => {
      networkCalls += 1;
      throw new Error("default network must not be called");
    };
    globalThis.fetch = Object.assign(async () => rejectNetwork(), { preconnect: rejectNetwork });
    process.env.MARKET_BOT_PROVIDER = "live-provider-must-not-be-created";
    try {
      const sample = await withAmbientIndexEnv(() =>
        runEvalSample({
          root,
          label: "offline",
          fixture: "equity-aapl-brief",
          sample: "1",
          llm: "replay",
        }),
      );
      expect(sample.status).toBe("completed");
      expect(sample.modelCalls).toEqual({ replayed: 3, live: 0 });
      expect(sample.modelReplayMisses.count).toBe(0);
      expect(
        Object.values(sample.responseUsage!.consumedResponses).reduce((a, b) => a + b, 0),
      ).toBe(3);
      expect(networkCalls).toBe(0);
    } finally {
      globalThis.fetch = savedFetch;
      if (savedProvider === undefined) {
        delete process.env.MARKET_BOT_PROVIDER;
      } else {
        process.env.MARKET_BOT_PROVIDER = savedProvider;
      }
    }
  });

  test.each(["replay", "live", "final-synthesis", "critique", "web-gather"] as const)(
    "caught HTTP misses invalidate %s samples and prevent subsequent live calls",
    async (mode) => {
      const root = await tempRoot();
      const fixture = await loadFixture(FIXTURE);
      const entries = Object.fromEntries(
        Object.entries(fixture.dataCassette.entries).filter(
          ([key]) => !key.includes("company-news"),
        ),
      );
      let liveCalls = 0;
      const sample = await runEvalSample({
        root,
        label: mode,
        fixture: fixture.name,
        sample: "1",
        llm: mode === "live" ? "live" : "replay",
        ...(mode !== "replay" && mode !== "live" ? { liveStages: mode } : {}),
        ...(mode !== "replay"
          ? {
              provider: {
                name: "fake-live",
                generate: async () => {
                  liveCalls += 1;
                  throw new Error("live model must not be called after an HTTP miss");
                },
              },
            }
          : {}),
        fetchImpl: makeReplayFetch({ entries }, fixture.dir),
      });
      expect(sample.status).toBe("incomplete");
      expect(sample.error).toContain("Refusing model call after HTTP replay failure");
      expect(sample.cassetteMisses.count).toBeGreaterThan(0);
      expect(sample.cassetteMisses.keys.join("\n")).toContain("company-news");
      expect(liveCalls).toBe(0);
      expect(sample.modelCalls.live).toBe(0);
      const summary = await writeEvalSummary(root, mode);
      expect(summary.samples[0]?.status).toBe("incomplete");
      expect(summary.samples[0]?.metrics.cassetteMisses).toBe(sample.cassetteMisses.count);
    },
  );

  test.each([false, true])(
    "reports a swallowed model replay miss (synthesis live: %s)",
    async (synthesisLive) => {
      const root = await tempRoot();
      const fixture = await loadFixture("equity-earnings-release-deep");
      const entries = Object.fromEntries(
        Object.entries(fixture.llmCassette.entries).filter(
          ([key]) => !key.startsWith("web-subject-profile|"),
        ),
      );
      let liveCalls = 0;
      const sample = await runEvalSample({
        root,
        label: "model-miss",
        fixture: fixture.name,
        sample: "1",
        llm: "replay",
        fetchImpl: await subjectFactsFetch(fixture.name, "0000320193"),
        provider: synthesisLive
          ? makeReplayProvider(
              { entries },
              {
                name: "fake-live",
                generate: async () => {
                  liveCalls += 1;
                  throw new Error("must not spend");
                },
              },
            )
          : makeReplayProvider({ entries }),
      });
      expect(sample.status).toBe("incomplete");
      if (!synthesisLive) {
        expect(sample.runDir).toBeDefined();
        expect(sample.error).toContain("Fixture replay incomplete");
      }
      expect(sample.cassetteMisses.count).toBe(0);
      expect(sample.modelReplayMisses.keys).toEqual(["web-subject-profile|gpt-6-luna"]);
      expect(sample.modelReplayMisses.errors[0]).toContain("0 recorded models");
      expect(liveCalls).toBe(0);
      const persisted = JSON.parse(
        await readFile(join(sample.sampleDir, "eval-sample.json"), "utf8"),
      );
      expect(persisted.modelReplayMisses).toEqual(sample.modelReplayMisses);
      const summary = await writeEvalSummary(root, "model-miss");
      expect(summary.samples[0]?.modelReplayMissKeys).toEqual(sample.modelReplayMisses.keys);
      expect(summary.samples[0]?.metrics.modelReplayMisses).toBe(1);
    },
  );

  test.each([
    { finalOnly: false, error: new Error("model down") },
    { finalOnly: true, error: new Error("model down") },
    { finalOnly: true, error: new SyntaxError("provider response decode failed") },
    { finalOnly: true, error: new Error("quota exceeded") },
    { finalOnly: true, error: new Error("model stopped early") },
  ])(
    "persists $error without a stale response (final synthesis only: $finalOnly)",
    async ({ finalOnly, error }) => {
      const root = await tempRoot();
      const fixture = await loadFixture(FIXTURE);
      const replay = makeReplayProvider(fixture.llmCassette);
      const failing = await withAmbientIndexEnv(() =>
        runEvalSample({
          root,
          label: "broken",
          fixture: FIXTURE,
          sample: "1",
          llm: "replay",
          provider: {
            name: "failing",
            generate: (request) =>
              !finalOnly || llmCassetteKey(request).startsWith("final-synthesis|")
                ? Promise.reject(error)
                : replay.generate(request),
          },
        }),
      );
      expect(failing.status).toBe("threw");
      expect(failing.error).toBe(error.message);
      const record = JSON.parse(
        await readFile(join(failing.sampleDir, "eval-sample.json"), "utf8"),
      );
      expect(record.errorStack).toContain(`${error.name}: ${error.message}`);
      expect(failing.runDir).toBeUndefined();
      expect(record.rawResponseContent).toBeUndefined();
      const metrics = await extractSampleMetrics(FIXTURE, "1", failing.sampleDir);
      expect(metrics.metrics[`status.${failing.status}`]).toBe(1);
      expect(metrics.unavailable).toContain("sourceGaps");
    },
  );

  test.each(["trailing brace", "missing brace", "malformed repair reply"])(
    "publishes a report after repairing final-synthesis JSON with a %s",
    async (malformation) => {
      const root = await tempRoot();
      const fixture = await loadFixture(FIXTURE);
      const replay = makeReplayProvider(fixture.llmCassette);
      const report = fixture.llmCassette.entries["final-synthesis|fixture-synthesis"]?.[0];
      expect(report).toBeDefined();
      const malformedAttempt = malformation === "malformed repair reply" ? 2 : 1;
      const prompts: Record<string, unknown>[] = [];
      const sample = await runEvalSample({
        root,
        label: "repaired-json",
        fixture: FIXTURE,
        sample: "1",
        llm: "replay",
        liveStages: "final-synthesis",
        provider: {
          name: replay.name,
          generate: async (request) => {
            if (!llmCassetteKey(request).startsWith("final-synthesis|")) {
              return replay.generate(request);
            }
            prompts.push(JSON.parse(request.messages[1]?.content ?? "{}"));
            const valid = report!;
            let { content } = valid;
            if (prompts.length === malformedAttempt) {
              content =
                malformation === "missing brace" ? valid.content.slice(0, -1) : `${valid.content}}`;
            } else if (prompts.length < malformedAttempt) {
              content = JSON.stringify({ ...JSON.parse(valid.content), summary: "Buy the dip." });
            }
            return { ...valid, content };
          },
        },
      });

      expect(sample.status).toBe("completed");
      expect(prompts).toHaveLength(malformedAttempt + 1);
      expect(sample.modelCalls).toEqual({ live: malformedAttempt + 1, replayed: 6 });
      expect(sample.tokens.live).toBeGreaterThan(0);
      expect(sample.tokens.replayed).toBeGreaterThan(0);
      expect(prompts[malformedAttempt]?.reportValidationErrors).toEqual(
        expect.arrayContaining([expect.stringContaining("JSON Parse error:")]),
      );
      expect(prompts[malformedAttempt]?.reportValidationErrors).toEqual(
        expect.arrayContaining([expect.stringContaining("one complete JSON object")]),
      );
      expect(existsSync(join(sample.runDir!, "report.json"))).toBe(true);
      expect(existsSync(join(sample.runDir!, "report.md"))).toBe(true);
      const { metrics } = await extractSampleMetrics(FIXTURE, "1", sample.sampleDir);
      expect(metrics["repairs.reportValidation"]).toBe(1);
      expect(metrics["repairs.predictionErrors"]).toBeUndefined();
    },
  );

  test("exhausts report repairs and retains raw malformed final-synthesis replies", async () => {
    const root = await tempRoot();
    const fixture = await loadFixture(FIXTURE);
    const replay = makeReplayProvider(fixture.llmCassette);
    const raw = `${JSON.stringify({ summary: "x".repeat(20_000) })}}`;
    let finalCalls = 0;
    const sample = await runEvalSample({
      root,
      label: "invalid-json",
      fixture: FIXTURE,
      sample: "1",
      llm: "replay",
      provider: {
        name: replay.name,
        generate: async (request) => {
          if (!llmCassetteKey(request).startsWith("final-synthesis|")) {
            return replay.generate(request);
          }
          finalCalls += 1;
          return { content: raw, tokenEstimate: 1, usage: { inputTokens: 5 } };
        },
      },
    });

    expect(sample.status).toBe("failed-final-synthesis");
    expect(finalCalls).toBe(4);
    const record = JSON.parse(await readFile(join(sample.sampleDir, "eval-sample.json"), "utf8"));
    expect(record.errorStack).toContain("FinalSynthesisRejectedError:");
    expect(record.error).toContain("JSON Parse error:");
    expect(record.rawResponseContent).toBe(raw.slice(0, 20_000));
    const rejected = JSON.parse(
      await readFile(join(sample.runDir!, "rejected-report.json"), "utf8"),
    );
    expect(rejected).toEqual({ rawResponseContent: record.rawResponseContent });
    const failure = JSON.parse(await readFile(join(sample.runDir!, "failure.json"), "utf8"));
    expect(failure.totalCalls).toBe(4);
    expect(failure.reportRepairReprompts).toBe(3);
    expect(existsSync(join(sample.runDir!, "report.json"))).toBe(false);
    const stages = JSON.parse(await readFile(join(sample.runDir!, "stages.json"), "utf8")) as {
      stage: string;
      content: string;
    }[];
    expect(
      stages.filter((stage) => stage.stage === "final-synthesis").map((stage) => stage.content),
    ).toEqual([raw, raw, raw, raw]);
    const { metrics } = await extractSampleMetrics(FIXTURE, "1", sample.sampleDir);
    expect(metrics["repairs.reportValidation"]).toBe(3);
    expect(metrics["repairs.predictionErrors"]).toBeUndefined();
    expect(metrics["tokens.final-synthesis.inputTokens"]).toBe(20);
    // A failed run's ledger rollup in failure.json wins over a StageOutputs re-rollup.
    await writeFile(
      join(sample.runDir!, "failure.json"),
      JSON.stringify({
        ...failure,
        cost: {
          ...failure.cost,
          usageByStage: [{ stage: "final-synthesis", calls: 5, inputTokens: "unknown" }],
        },
      }),
    );
    const fromFailure = await extractSampleMetrics(FIXTURE, "1", sample.sampleDir);
    expect(fromFailure.metrics["tokens.final-synthesis.inputTokens"]).toBeUndefined();
    const summary = await writeEvalSummary(root, "invalid-json");
    expect(formatEvalCompare(summary, await readEvalSummary(root, "invalid-json"))).toContain(
      `| ${FIXTURE} | status.failed-final-synthesis | 1 [1–1] | 1 [1–1] |`,
    );
  });

  test("keeps a valid JSON non-object outside the parse-error repair boundary", async () => {
    const root = await tempRoot();
    const fixture = await loadFixture(FIXTURE);
    const replay = makeReplayProvider(fixture.llmCassette);
    let finalCalls = 0;
    const sample = await runEvalSample({
      root,
      label: "invalid-shape",
      fixture: FIXTURE,
      sample: "1",
      llm: "replay",
      provider: {
        name: replay.name,
        generate: async (request) => {
          if (!llmCassetteKey(request).startsWith("final-synthesis|")) {
            return replay.generate(request);
          }
          finalCalls += 1;
          return { content: "[]", tokenEstimate: 1 };
        },
      },
    });
    expect(sample.status).toBe("threw");
    expect(sample.error).toBe("Model report payload must be a JSON object");
    expect(finalCalls).toBe(1);
    expect(sample.runDir).toBeUndefined();
  });

  test("keeps retained Source Gaps of a failed final synthesis and marks report metrics unavailable", async () => {
    const root = await tempRoot();
    const failed = await runEvalSample({
      root,
      label: "failed",
      fixture: FIXTURE,
      sample: "1",
      llm: "replay",
      provider: await summaryOverrideProvider("Buy the dip."),
    });
    expect(failed.status).toBe("failed-final-synthesis");
    const { metrics, unavailable } = await extractSampleMetrics(FIXTURE, "1", failed.sampleDir);
    expect(metrics["repairs.researchLanguage"]).toBeGreaterThan(0);
    expect(metrics["repairs.predictionErrors"]).toBeUndefined();
    expect(Object.keys(metrics).some((key) => key.startsWith("sourceGaps."))).toBe(true);
    expect(unavailable).toEqual([
      "predictions",
      "citations",
      "dataGaps",
      "integrity",
      "postSynthesisAudit",
      "synthesis",
    ]);
  });

  test("classifies repairs by nonempty reason and pruned integrity findings by section", async () => {
    const root = await tempRoot();
    const sample = await runEvalSample({
      root,
      label: "base",
      fixture: FIXTURE,
      sample: "1",
      llm: "replay",
      provider: await summaryOverrideProvider("Observed price was $12."),
    });
    const runDir = sample.runDir!;
    const stages = JSON.parse(await readFile(join(runDir, "stages.json"), "utf8")) as unknown[];
    await writeFile(
      join(runDir, "stages.json"),
      JSON.stringify([
        ...stages,
        repairStage({
          predictionErrors: [],
          reportValidationErrors: [
            'Report contains trade-action language: "you should"',
            'Catalog figure hint: risks[0].text types "12.5%", which equals the catalog value of <<metric:a.b>>',
          ],
          catalogFigureHints: 1,
        }),
        repairStage({ reportValidationErrors: ["Report probability must be finite"] }),
        repairStage({ predictionErrors: ["pred-1 horizon out of range"] }),
      ]),
    );
    const { metrics } = await extractSampleMetrics(FIXTURE, "1", sample.sampleDir);
    expect(metrics["repairs.researchLanguage"]).toBe(1);
    expect(metrics["repairs.reportValidation"]).toBe(1);
    expect(metrics["repairs.predictionErrors"]).toBe(1);
    expect(metrics["repairs.catalogFigureHints"]).toBe(1);
    expect(metrics["integrity.pruned.summary"]).toBe(1);
  });

  test("summarizes completed samples beside an incomplete one", async () => {
    const root = await tempRoot();
    await runEvalSample({ root, label: "partial", fixture: FIXTURE, sample: "1", llm: "replay" });
    await mkdir(join(root, "partial", FIXTURE, "2"));
    const summary = await writeEvalSummary(root, "partial");
    expect(summary.samples.map((sample) => sample.status)).toEqual(["completed", "incomplete"]);
    const compare = formatEvalCompare(summary, summary);
    expect(compare).toContain(`| ${FIXTURE} | status.incomplete | 0.50 [0–1] | 0.50 [0–1] |`);
    expect(compare).toMatch(/\| tokens\.total \| \d+ \[\d+–\d+\] \(n=1\/2\) \|/u);
  });

  test("compares labels with absent counts as 0 and absent ratios dropped from n", () => {
    const summary = (label: string, metrics: Record<string, number>[]) => ({
      label,
      samples: metrics.map((sampleMetrics, index) => ({
        fixture: FIXTURE,
        sample: String(index + 1),
        status: "completed" as const,
        cassetteMissKeys: [],
        modelReplayMissKeys: [],
        metrics: sampleMetrics,
        unavailable: [],
      })),
    });
    const compare = formatEvalCompare(
      summary("base", [
        { "citations.coverage": 0.5, "predictions.count": 2 },
        { "status.threw": 1 },
      ]),
      summary("next", [{ "citations.coverage": 1, "predictions.count": 4 }]),
    );
    expect(compare).toContain(
      `| ${FIXTURE} | citations.coverage | 0.50 [0.50–0.50] (n=1/2) | 1 [1–1] |`,
    );
    expect(compare).toContain(`| ${FIXTURE} | predictions.count | 1 [0–2] | 4 [4–4] |`);
    expect(compare).toContain(`| ${FIXTURE} | status.threw | 0.50 [0–1] | 0 [0–0] |`);

    const oldLabel = formatEvalCompare(
      summary("old", [
        {
          "integrity.advisory.weak-evidence-posture-missing": 2,
          "postSynthesisAudit.weak-evidence-posture-missing": 3,
        },
      ]),
      summary("new", [{ "postSynthesisAudit.weak-evidence-posture-missing": 3 }]),
    );
    expect(oldLabel).not.toContain("integrity.advisory");
    expect(oldLabel).toContain(
      `| ${FIXTURE} | postSynthesisAudit.weak-evidence-posture-missing | 3 [3–3] | 3 [3–3] |`,
    );
  });

  test("compares usage counts as measured-only, labeling unknown samples instead of averaging 0", () => {
    const summary = (label: string, metrics: Record<string, number>[]) => ({
      label,
      samples: metrics.map((sampleMetrics, index) => ({
        fixture: FIXTURE,
        sample: String(index + 1),
        status: "completed" as const,
        cassetteMissKeys: [],
        modelReplayMissKeys: [],
        metrics: sampleMetrics,
        unavailable: [],
      })),
    });
    const compare = formatEvalCompare(
      summary("base", [{ "tokens.web-gather": 100 }, { "tokens.web-gather": 120 }]),
      summary("next", [
        { "tokens.web-gather": 100, "tokens.web-gather.inputTokens": 90 },
        { "tokens.web-gather": 120 },
      ]),
    );
    expect(compare).toContain(
      `| ${FIXTURE} | tokens.web-gather.inputTokens | — (n=0/2) | 90 [90–90] (n=1/2) |`,
    );
    expect(compare).toContain(`| ${FIXTURE} | tokens.web-gather | 110 [100–120] | 110 [100–120] |`);
  });

  test("a synthesis-only sample whose second call threw reports its usage as unknown", async () => {
    const root = await tempRoot();
    await mkdir(join(root, "partial", "1"), { recursive: true });
    await writeFile(
      join(root, "partial", "1", "eval-sample.json"),
      JSON.stringify({
        status: "failed",
        durationMs: 1,
        modelCalls: { replayed: 0, live: 1 },
        modelReplayMisses: [],
        metrics: { calls: 1 },
        tokens: { replayed: 0, live: 25 },
        attemptedCalls: 2,
        completedCalls: 1,
      }),
    );
    await writeFile(
      join(root, "partial", "1", "synthesis.json"),
      JSON.stringify({
        stageOutputs: [{ stage: "final-synthesis", tokenEstimate: 25, usage: { inputTokens: 20 } }],
        regeneratedAnalysis: [],
      }),
    );
    await writeFile(
      join(root, "partial", "summary.json"),
      JSON.stringify({ scope: "final-synthesis-only", samples: [{ dir: "/moved/partial/1" }] }),
    );

    const summary = await readEvalSummary(root, "partial");
    const [sample] = summary.samples;
    expect(sample?.metrics["tokens.final-synthesis.inputTokens"]).toBeUndefined();
    expect(sample?.unavailable).not.toContain("tokens");
  });

  test("compares final-synthesis-only labels and rejects comparing across scopes", async () => {
    const root = await tempRoot();
    const fixtureSample = await runEvalSample({
      root,
      label: "fixtures",
      fixture: FIXTURE,
      sample: "1",
      llm: "replay",
    });
    const fixtures = await writeEvalSummary(root, "fixtures");
    const writeLabel = async (
      label: string,
      samples: (Record<string, unknown> | undefined)[],
      dirs = samples.map((_, index) => `/moved/${label}/${String(index + 1)}`),
    ) => {
      for (const [index, sample] of samples.entries()) {
        await mkdir(join(root, label, String(index + 1)), { recursive: true });
        await writeFile(
          join(root, label, String(index + 1), "eval-sample.json"),
          JSON.stringify(
            sample === undefined
              ? {}
              : {
                  modelCalls: { replayed: 0, live: 1 },
                  modelReplayMisses: [],
                  metrics: { calls: 1 },
                  ...sample,
                },
          ),
        );
      }
      await writeFile(
        join(root, label, "summary.json"),
        JSON.stringify({ scope: "final-synthesis-only", samples: dirs.map((dir) => ({ dir })) }),
      );
    };
    const figureDefects = {
      unmatchedFigures: [{ location: "keyFindings[0]", figures: ["$1", "2%"] }],
    };
    await writeLabel("base", [
      {
        status: "completed",
        durationMs: 10,
        tokens: { replayed: 0, live: 100 },
        defects: figureDefects,
      },
      { status: "failed", durationMs: 30, tokens: { replayed: 0, live: 300 } },
      undefined,
    ]);
    await writeLabel("next", [
      {
        status: "completed",
        durationMs: 20,
        tokens: { replayed: 0, live: 50 },
        defects: figureDefects,
      },
    ]);
    const synthesisOutputs = JSON.stringify({
      stageOutputs: [
        { stage: "final-synthesis", content: JSON.stringify({ keyFindings: [] }) },
        {
          stage: "final-synthesis",
          content: JSON.stringify({
            keyFindings: [{ text: "Close <<metric:market-session.close>>, up 2%." }],
          }),
        },
      ],
    });
    const usage = { inputTokens: 40, outputTokens: 5 };
    await writeFile(
      join(root, "next", "1", "synthesis.json"),
      JSON.stringify({
        ...(JSON.parse(synthesisOutputs) as { stageOutputs: Record<string, unknown>[] }),
        stageOutputs: (
          JSON.parse(synthesisOutputs) as { stageOutputs: Record<string, unknown>[] }
        ).stageOutputs.map((row) => ({ ...row, tokenEstimate: 45, usage })),
        regeneratedAnalysis: [{ stage: "critique", tokenEstimate: 45, usage }],
      }),
    );
    await writeFile(join(root, "base", "1", "synthesis.json"), synthesisOutputs);
    await writeFile(
      join(root, "base", "1", "report.json"),
      await readFile(join(fixtureSample.runDir!, "report.json")),
    );
    await writeFile(
      join(root, "base", "1", "validation.json"),
      JSON.stringify({
        integrity: {
          reportIntegrity: "medium",
          prunedItemCount: 1,
          pruned: [{ location: "keyFindings[2]" }],
          advisories: [],
        },
      }),
    );
    const base = await readEvalSummary(root, "base");
    expect(base.samples.map((sample) => sample.status)).toEqual([
      "completed",
      "failed-final-synthesis",
      "incomplete",
    ]);
    const compare = formatEvalCompare(base, await readEvalSummary(root, "next"));
    expect(compare).toContain(
      "| final-synthesis-only | modelTokens.live | 200 [100–300] (n=2/3) | 50 [50–50] |",
    );
    expect(compare).toContain(
      "| final-synthesis-only | durationMs | 20 [10–30] (n=2/3) | 20 [20–20] |",
    );
    expect(compare).toContain(
      "| final-synthesis-only | synthesis.calls | 1 [1–1] (n=2/3) | 1 [1–1] |",
    );
    // Every recorded attempt and regenerated analysis call counts; samples without usage stay unknown.
    expect(compare).toContain(
      "| final-synthesis-only | tokens.final-synthesis.inputTokens | — (n=0/3) | 80 [80–80] |",
    );
    expect(compare).toContain(
      "| final-synthesis-only | tokens.critique.outputTokens | — (n=0/3) | 5 [5–5] |",
    );
    // These samples name no capture, so without its catalog Metric References stay unmeasured.
    expect(compare).not.toContain("synthesis.metricReferences");
    for (const [metric, value] of [
      ["typedFigures", 1],
      ["unmatchedFigures", 2],
    ] as const) {
      expect(compare).toContain(
        `| final-synthesis-only | synthesis.${metric} | ${String(value)} [${String(value)}–${String(value)}] (n=1/3) | ${String(value)} [${String(value)}–${String(value)}] |`,
      );
    }
    expect(compare).toMatch(
      /\| final-synthesis-only \| predictions\.count \| \d+ \[\d+–\d+\] \(n=1\/3\) \| — \(n=0\/1\) \|/u,
    );
    expect(compare).toContain(
      "| final-synthesis-only | integrity.label.medium | 1 [1–1] (n=1/3) | — (n=0/1) |",
    );
    expect(compare).toContain(
      "| final-synthesis-only | integrity.pruned.keyFindings | 1 [1–1] (n=1/3) | — (n=0/1) |",
    );

    await writeFile(
      join(root, "next", "1", "validation.json"),
      JSON.stringify({
        integrity: { reportIntegrity: "high", prunedItemCount: "0" },
      }),
    );
    const nextSummary = await readEvalSummary(root, "next");
    expect(nextSummary.samples[0]!.unavailable).toContain("integrity");

    await writeFile(
      join(root, "next", "1", "validation.json"),
      JSON.stringify({ warnings: [{ code: "weak-evidence-posture-missing" }, null] }),
    );
    const warnedSummary = await readEvalSummary(root, "next");
    expect(
      warnedSummary.samples[0]!.metrics["postSynthesisAudit.weak-evidence-posture-missing"],
    ).toBe(1);
    expect(warnedSummary.samples[0]!.unavailable).not.toContain("postSynthesisAudit");

    await writeLabel("escape", [undefined], ["/moved/.."]);
    await expect(readEvalSummary(root, "escape")).rejects.toThrow("Eval path segment must match");

    expect(() => formatEvalCompare(fixtures, base)).toThrow(
      "Cannot compare eval labels of different scopes: fixtures (fixtures) vs base (final-synthesis-only)",
    );
  });

  test("--input refuses --no-judge with --ablate before reading the input", async () => {
    const child = Bun.spawn(
      [
        process.execPath,
        "run",
        "scripts/eval-deep.ts",
        "--input",
        "/nonexistent/final-synthesis-input.json",
        "--label",
        "x",
        "--ablate",
        "critique",
        "--no-judge",
      ],
      { cwd: join(import.meta.dir, ".."), stdout: "pipe", stderr: "pipe" },
    );
    expect(await child.exited).not.toBe(0);
    expect(await new Response(child.stderr).text()).toContain("[--ablate <arm> | --no-judge]");
    expect(await new Response(child.stdout).text()).toBe("");
  });

  test.each([
    { script: "eval-deep.ts", args: (dir: string) => ["--fixtures", dir, "--label", "incomplete"] },
    { script: "replay-fixture-run.ts", args: (dir: string) => [dir, "--live"] },
  ])(
    "$script rejects an incomplete fixture before any replay or output",
    async ({ script, args }) => {
      const dir = join(await mkdtemp(join(tmpdir(), "market-bot-incomplete-")), "fixture");
      const source = join(import.meta.dir, "fixtures/runs/equity-aapl-brief");
      await mkdir(dir);
      for (const file of ["data-cassette.json", "llm-cassette.json"]) {
        await writeFile(join(dir, file), await readFile(join(source, file)));
      }
      const meta = JSON.parse(await readFile(join(source, "meta.json"), "utf8"));
      await writeFile(
        join(dir, "meta.json"),
        JSON.stringify({ ...meta, replayClassification: "incomplete" }),
      );
      const child = Bun.spawn([process.execPath, "run", `scripts/${script}`, ...args(dir)], {
        cwd: join(import.meta.dir, ".."),
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(await child.exited).toBe(1);
      expect(await new Response(child.stderr).text()).toBe(
        `Fixture ${dir} is not replayable: replayClassification "incomplete"\n`,
      );
      expect(await new Response(child.stdout).text()).toBe("");
      await rm(dirname(dir), { recursive: true, force: true });
    },
  );
});

describe("approval subset calibrated on judge telemetry", () => {
  const fixture = join(import.meta.dir, "fixtures/eval-cases/judge-telemetry.json");
  const arms = {
    ablation: "market-behavior-analysis",
    control: "market-behavior-analysis-control",
  };
  const codex = { provider: "codex", model: "gpt-6-luna" };

  test("lands within 25% of each mb-pilot2 capture's actual spend, worst case above it", async () => {
    const { samples } = await readJudgeTelemetry(await tempRoot(), fixture);
    expect(samples).toHaveLength(18);
    // Per-arm dry-run estimates of each capture (scratch dry runs, no live calls).
    const captures = {
      "2026-10-16T15-39-22-261Z-db41e526": [99, 191_806, 8_011_095, 7_558_783],
      "2026-10-18T08-13-28-001Z-1e2720bc": [108, 137_162, 8_530_615, 8_089_445],
      "2026-10-20T07-09-03-517Z-6b4aa8ab": [105, 137_665, 8_495_443, 7_895_813],
    } as const;
    for (const [
      capture,
      [judgeItems, expectedPerRun, ablationWorst, controlWorst],
    ] of Object.entries(captures)) {
      const estimate = (totalWorstPerRun: number) =>
        ({
          judgeItems,
          expectedPerRun,
          totalWorstPerRun,
          judgeAlwaysCanceled: { items: 0, perRun: 0, earlyStopPerRun: 0 },
        }) as unknown as Parameters<typeof approvalSubsetEstimate>[0];
      const calibration = calibrateJudge(samples, codex, { capture, ...arms });
      expect(calibration?.cancelShare.ablation).toBeGreaterThan(0.5);
      const subset = approvalSubsetEstimate(
        estimate(ablationWorst),
        estimate(controlWorst),
        3,
        calibration,
      );
      const actual = samples
        .filter((row) => row.capture === capture)
        .reduce((sum, row) => sum + (row as unknown as { liveTokens: number }).liveTokens, 0);
      expect(Math.abs(subset.expected / actual - 1)).toBeLessThanOrEqual(0.25);
      expect(subset.worst).toBeGreaterThanOrEqual(actual);
    }
  });

  test("every --input plan discloses whether the capture's overhead fits the configured judge", () => {
    const api = { provider: "openai", model: "gpt-6-luna" };
    expect(overheadDisclosure(codex, codex, 20_000)).toBe(
      "~20000 overhead tokens/call measured on the capture's own codex/gpt-6-luna calls",
    );
    expect(overheadDisclosure(api, codex, 300)).toMatch(
      /^overhead unknown: the capture ran openai\/gpt-6-luna, not codex\/gpt-6-luna/u,
    );
    expect(overheadDisclosure(undefined, codex, 300)).toMatch(/an unrecorded provider/u);
    expect(overheadDisclosure(codex, undefined, 300)).toMatch(/unresolved provider/u);
  });

  test("matches provider and model exactly, keeps cancellation per capture and arm, skips unusable records", async () => {
    const root = await tempRoot();
    const write = async (dir: string, sample: unknown) => {
      await mkdir(join(root, dir), { recursive: true });
      await writeFile(join(root, dir, "eval-sample.json"), JSON.stringify(sample));
    };
    const judged = {
      status: "completed",
      input: "/runs/cap-x/replay/final-synthesis-input.json",
      arm: { name: arms.control },
      judged: {
        judge: { provider: "anthropic", model: "claude-x" },
        items: 10,
        units: Array.from({ length: 5 }, () => ({})),
      },
      modelCalls: { judge: 10 },
      tokens: { judge: 1000 },
    };
    await write("b/control-1", judged);
    await write("b/legacy-1", { ...judged, judged: { items: 10, units: [] } });
    await write("b/nan-1", { ...judged, tokens: { judge: "many" } });
    await writeFile(join(root, "b", "truncated.json"), "{");
    await mkdir(join(root, "b", "broken-1"), { recursive: true });
    await writeFile(join(root, "b", "broken-1", "eval-sample.json"), '{"status":');
    const { samples, skipped } = await readJudgeTelemetry(root, fixture);
    expect(samples).toHaveLength(19);
    expect(skipped).toBe(3);
    expect(
      calibrateJudge(
        samples,
        { provider: "openai", model: "gpt-6-luna" },
        { capture: "x", ...arms },
      ),
    ).toBeUndefined();
    expect(
      calibrateJudge(
        samples,
        { provider: "anthropic", model: "claude-x" },
        { capture: "cap-x", ...arms },
      ),
    ).toEqual({
      samples: 1,
      tokensPerCall: 100,
      votesPerJudgedItem: 2,
      cancelShare: { control: 0.5 },
    });
    expect(calibrateJudge(samples, codex, { capture: "cap-x", ...arms })?.cancelShare).toEqual({});
    expect(await readJudgeTelemetry(root, join(root, "missing.json"))).toMatchObject({
      skipped: 3,
    });
  });
});

const unit = (verdict: string, kind = "contradiction", location = "keyFindings[0]") => ({
  location,
  kind,
  verdict,
});
const sample = (
  status: string,
  staleSupport: number,
  judged?: { contradictions: number; units: object[]; unconveyed?: string[]; shared?: string[] },
) => ({
  status,
  defects: {
    staleSupport: Array.from({ length: staleSupport }, (_, i) => `risks[${String(i)}]`),
  },
  ...(judged === undefined
    ? {}
    : {
        judged: {
          contradictions: Array.from({ length: judged.contradictions }, () => "keyFindings[0]"),
          unconveyed: judged.unconveyed ?? [],
          sharedConveyance: judged.shared ?? [],
          units: judged.units,
        },
      }),
});
async function writeAblateLabel(
  root: string,
  label: string,
  arm: string | undefined,
  samples: Record<string, object>,
): Promise<void> {
  const dir = join(root, label);
  for (const [name, record] of Object.entries(samples)) {
    await mkdir(join(dir, name), { recursive: true });
    await writeFile(join(dir, name, "eval-sample.json"), JSON.stringify(record));
  }
  await writeFile(
    join(dir, "summary.json"),
    JSON.stringify({
      scope: "final-synthesis-only",
      ...(arm === undefined ? {} : { arm: { name: arm } }),
      samples: Object.keys(samples).map((name) => ({ dir: `/elsewhere/${label}/${name}` })),
    }),
  );
}
const judgedUnits = [unit("no"), unit("yes"), unit("insufficient-evidence"), unit("no")];

describe("eval-deep --decide", () => {
  test("reads paired samples into the stage deletion statistics", async () => {
    const root = await tempRoot();
    await writeAblateLabel(root, "decide", "market-behavior-analysis", {
      "control-1": sample("completed", 1, {
        contradictions: 1,
        units: [...judgedUnits, unit("yes", "conveyance", "ubs")],
      }),
      "ablation-1": sample("completed", 0, {
        contradictions: 2,
        units: [unit("no"), unit("yes"), unit("yes"), unit("no")],
        shared: ["ubs"],
      }),
      "control-2": sample("completed", 0, {
        contradictions: 1,
        units: [...judgedUnits, unit("yes", "conveyance", "ubs")],
      }),
      "ablation-2": sample("completed", 1, {
        contradictions: 2,
        units: [...judgedUnits, unit("yes", "conveyance", "ubs")],
      }),
    });
    const input = await readStageDeletionInput(root, ["decide"]);
    expect(input).toMatchObject({
      arm: "market-behavior-analysis",
      control: { decide: [2, 1] },
      ablation: { decide: [2, 3] },
      conveyance: { ubs: { control: [true, true], ablation: [true, true] } },
      insufficientEvidence: {
        control: { insufficientEvidence: 2, judged: 8 },
        ablation: { insufficientEvidence: 1, judged: 8 },
      },
    });
    const stats = stageDeletionStatistics(input);
    expect(stats).toMatchObject({ captures: 1, meanDifference: 1, vetoes: [] });
    const text = formatStageDeletionStatistics(stats);
    expect(text).toContain("Mean paired difference (ablation - control score): 1.000");
    expect(text).toContain("Vetoes: none");

    await writeAblateLabel(root, "decide-failed", "market-behavior-analysis", {
      "control-1": sample("completed", 0, { contradictions: 0, units: judgedUnits }),
      "ablation-1": sample("failed", 0),
    });
    const both = stageDeletionStatistics(
      await readStageDeletionInput(root, ["decide", "decide-failed"]),
    );
    expect(both.captures).toBe(2);
    expect(both.vetoes).toEqual(["failed or missing sample: decide-failed ablation"]);
    expect(formatStageDeletionStatistics(both)).toContain(
      "Mean paired difference (ablation - control score): not computed (vetoed)",
    );
  });

  test("refuses labels without judged --ablate data", async () => {
    const root = await tempRoot();
    await expect(readStageDeletionInput(root, ["missing"])).rejects.toThrow(
      "No readable eval summary for label missing",
    );
    await writeAblateLabel(root, "plain", undefined, { "1": sample("completed", 0) });
    await expect(readStageDeletionInput(root, ["plain"])).rejects.toThrow(
      "plain is not an --ablate label",
    );
    await writeAblateLabel(root, "unjudged", "critique", {
      "control-1": sample("completed", 0),
      "ablation-1": sample("completed", 0),
    });
    await expect(readStageDeletionInput(root, ["unjudged"])).rejects.toThrow(
      "unjudged has no judged control/ablation samples",
    );
    await writeAblateLabel(root, "old", "critique", {
      "control-1": { status: "completed", judged: { contradictions: [] } },
    });
    await expect(readStageDeletionInput(root, ["old"])).rejects.toThrow("predates judged.units");
    await writeAblateLabel(root, "critique-arm", "critique", {
      "control-1": sample("completed", 0, { contradictions: 0, units: judgedUnits }),
      "ablation-1": sample("completed", 0, { contradictions: 0, units: judgedUnits }),
    });
    await writeAblateLabel(root, "mbx", "market-behavior-analysis", {
      "control-1": sample("completed", 0, { contradictions: 0, units: judgedUnits }),
      "ablation-1": sample("completed", 0, { contradictions: 0, units: judgedUnits }),
    });
    await expect(readStageDeletionInput(root, ["critique-arm", "mbx"])).rejects.toThrow(
      "Labels mix ablation arms",
    );
    await expect(readStageDeletionInput(root, ["mbx", "critique-arm", "mbx"])).rejects.toThrow(
      "Duplicate eval label: mbx",
    );
    const valid = sample("completed", 0, { contradictions: 0, units: judgedUnits }) as {
      defects: object;
      judged: Record<string, unknown>;
    };
    for (const [name, record, message] of [
      [
        "no-contradictions",
        { ...valid, judged: { ...valid.judged, contradictions: undefined } },
        "no-contradictions/control-1: judged.contradictions must be a string array",
      ],
      [
        "no-unconveyed",
        { ...valid, judged: { ...valid.judged, unconveyed: undefined } },
        "no-unconveyed/control-1: judged.unconveyed must be a string array",
      ],
      [
        "bad-unit",
        { ...valid, judged: { ...valid.judged, units: [unit("no"), { kind: "contradiction" }] } },
        "bad-unit/control-1: judged.units must be rows with location, kind and verdict",
      ],
      [
        "no-stale",
        { ...valid, defects: {} },
        "no-stale/control-1: defects.staleSupport must be a string array",
      ],
    ] as const) {
      await writeAblateLabel(root, name, "critique", { "control-1": record, "ablation-1": valid });
      await expect(readStageDeletionInput(root, [name])).rejects.toThrow(message);
    }
  });

  test.each([
    { args: ["--decide"], stderr: "--decide <ablate-label>" },
    { args: ["--decide", "x", "--yes"], stderr: "--decide <ablate-label>" },
    { args: ["--decide", "x", "--samples", "3"], stderr: "--decide <ablate-label>" },
    { args: ["--decide", "x", "--bogus"], stderr: "Unknown option '--bogus'" },
    {
      args: ["--decide", "decide-test-label-that-does-not-exist"],
      stderr: "No readable eval summary for label decide-test-label-that-does-not-exist",
    },
  ])("refuses $args before printing anything", async ({ args, stderr }) => {
    const child = Bun.spawn([process.execPath, "run", "scripts/eval-deep.ts", ...args], {
      cwd: join(import.meta.dir, ".."),
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(await child.exited).not.toBe(0);
    expect(await new Response(child.stderr).text()).toContain(stderr);
    expect(await new Response(child.stdout).text()).toBe("");
  });
});
