import { withRunCapture } from "./replay/capture";
import { basename, join } from "node:path";
import { commandBanner, isResearchCommand, parseArgs, type ResearchCommand } from "./cli/args";
import {
  defaultPeerUniverseLearnedPath,
  resolveConfig,
  type AppConfig,
  type SourceOptions,
} from "./config";
import { runAlphaSearchWorkflow } from "./alpha-search/workflow";
import { LEAD_THESES_DEADLINE_MS } from "./alpha-search/lead-theses";
import { renderAlphaSearchAnalyticsConsole } from "./alpha-search/run-analytics-console";
import { createProvider } from "./model/factory";
import type { ModelProvider } from "./model/types";
import { writeProviderHealthSummary } from "./health/provider-health";
import { persistResearchJob } from "./research/orchestrator";
import { isFinalSynthesisRejectedError } from "./research/final-synthesis";
import { PostSynthesisError } from "./research/finalize-synthesis";
import { buildSourcePlan } from "./research/source-plan";
import {
  renderRunAnalyticsConsole,
  renderSubsystemOutcomeConsoleLine,
} from "./research/run-analytics-console";
import { rollupSubsystemOutcomes } from "./research/subsystem-outcomes";
import {
  commandWithResolvedResearchSubject,
  resolveResearchSubject,
} from "./research/research-subject-identity";
import type { ResolvedResearchSubject } from "./domain/research-subject";
import { collectSources } from "./sources/collector";
import { readRunSubsystemOutcomesFromDisk } from "./run-artifact-index-rows";
import { pruneCache } from "./sources/cache";
import { buildAndWriteCalibration, runScorePass, type ScorePassOptions } from "./scoring/index";
import { renderCalibrationConsole } from "./scoring/calibration-console";
import { renderScoreRepair, repairScore } from "./scoring/repair";
import {
  buildThesisDelta,
  rebuildHistoryArtifacts,
  rebuildHistoryArtifactsIfStale,
  renderSearchResults,
  renderThesisDelta,
  searchHistoryIndex,
} from "./history/artifacts";
import { rebuildRunArtifactIndex, writeThroughRunArtifactIndex } from "./run-artifact-index";
import { rebuildRunArtifactIndexIfStale } from "./run-artifact-index-repair";
import { runDeepEquity } from "./deep-equity";
import { isRecord, readStringVerbatim } from "./guards";
import { progress } from "./progress";
import { readJsonFile } from "./run-artifact-json-reader";
import { RUN_ARTIFACT_FILES } from "./run-artifact-layout";
import { withSharedStateLock } from "./shared-state-lock";
import { assertRunStagingUsable } from "./artifacts";
import {
  planForecastGrid,
  renderForecastGridDryRun,
  runForecastGridJob,
} from "./forecast/grid-job";
import type { FetchLike } from "./sources/types";
import { peerUniverseSeam } from "./research/peer-universe-seam";
import { readExportProducer } from "./export-envelope";
import { runTickerCheck } from "./ticker-check/ticker-check";

export interface RunCliDependencies {
  readonly createProvider?: (config: AppConfig) => ModelProvider;
  readonly runAlphaSearchWorkflow?: typeof runAlphaSearchWorkflow;
  readonly collectSources?: typeof collectSources;
  readonly persistResearchJob?: typeof persistResearchJob;
  readonly runDeepEquity?: typeof runDeepEquity;
  readonly runScorePass?: typeof runScorePass;
  readonly repairScore?: typeof repairScore;
  readonly buildAndWriteCalibration?: typeof buildAndWriteCalibration;
  readonly rebuildHistoryArtifacts?: typeof rebuildHistoryArtifacts;
  readonly rebuildRunArtifactIndex?: typeof rebuildRunArtifactIndex;
  readonly writeThroughRunArtifactIndex?: typeof writeThroughRunArtifactIndex;
  readonly rebuildRunArtifactIndexIfStale?: typeof rebuildRunArtifactIndexIfStale;
  readonly searchHistoryIndex?: typeof searchHistoryIndex;
  readonly buildThesisDelta?: typeof buildThesisDelta;
  readonly fetchImpl?: FetchLike;
  readonly now?: () => Date;
}

export function scorePassOptions(sourceOptions: SourceOptions): ScorePassOptions {
  const providerOptions = {
    ...(sourceOptions.fredApiKey !== undefined ? { fredApiKey: sourceOptions.fredApiKey } : {}),
    ...(sourceOptions.tradierApiToken !== undefined
      ? { tradierApiToken: sourceOptions.tradierApiToken }
      : {}),
    ...(sourceOptions.massiveApiKey !== undefined
      ? { massiveApiKey: sourceOptions.massiveApiKey }
      : {}),
  };

  if (sourceOptions.cacheDisabled === true || sourceOptions.cacheDir === undefined) {
    return providerOptions;
  }

  return { closeCacheDir: sourceOptions.cacheDir, ...providerOptions };
}

async function updateRunArtifactIndex(
  dataDir: string,
  runDirNames: readonly string[],
  dependencies: Pick<
    RunCliDependencies,
    "writeThroughRunArtifactIndex" | "rebuildRunArtifactIndexIfStale"
  >,
  dbPath: string | undefined,
): Promise<void> {
  const normalizedRunDirs = [
    ...new Set(runDirNames.map((runDir) => basename(runDir)).filter((name) => name !== "")),
  ];
  await (dependencies.writeThroughRunArtifactIndex ?? writeThroughRunArtifactIndex)(
    dataDir,
    normalizedRunDirs,
    dbPath === undefined ? {} : { dbPath },
  ).catch((error: unknown) => {
    process.stderr.write(
      `Run artifact index update failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
  });
  await (dependencies.rebuildRunArtifactIndexIfStale ?? rebuildRunArtifactIndexIfStale)(
    dataDir,
    dbPath === undefined ? {} : { dbPath },
  ).catch((error: unknown) => {
    process.stderr.write(
      `Run artifact index stale-rebuild failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
  });
}

// Run-quality digest goes to stderr so stdout stays reserved for the run-dir path.
// The run is already persisted by call time, so a cosmetic summary must never abort it.
function emitRunQualitySummary(render: () => string): void {
  try {
    process.stderr.write(`${render()}\n`);
  } catch (error: unknown) {
    process.stderr.write(
      `Run quality summary failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
  }
}

function emitUnresolvedResearchSubjectGuidance(subject: ResolvedResearchSubject | undefined): void {
  if (subject?.status !== "unresolved" || subject.supportedSubjects === undefined) {
    return;
  }
  const supportedSubjects = subject.supportedSubjects
    .map((supportedSubject) => supportedSubject.displayName)
    .join(", ");
  const closestMatch =
    subject.closestMatch === undefined
      ? undefined
      : `${subject.closestMatch.displayName} (${subject.closestMatch.subjectKey})`;
  process.stderr.write(
    `${[
      `Research subject unresolved: "${subject.input}".`,
      `Supported subjects: ${supportedSubjects}.`,
      ...(closestMatch !== undefined ? [`Closest match: ${closestMatch}.`] : []),
    ].join("\n")}\n`,
  );
}

export async function runCli(
  argv: readonly string[],
  dependencies: RunCliDependencies = {},
): Promise<string> {
  const command = parseArgs(argv);
  // Banner is unconditional, and precedes config resolution so a misconfigured run
  // Still says what it was trying to do. Stdout stays reserved for the command result.
  process.stderr.write(`${commandBanner(command)}\n`);
  const config = resolveConfig(process.env, {
    validateAlphaSearchOptions:
      command.jobType === "alpha-search" || command.jobType === "ticker-check",
  });
  const now = dependencies.now ?? (() => new Date());
  const runScore = dependencies.runScorePass ?? runScorePass;
  const writeCalibration = dependencies.buildAndWriteCalibration ?? buildAndWriteCalibration;

  const locked = <T>(run: () => Promise<T>): Promise<T> => withSharedStateLock(config.dataDir, run);

  // Read-only facts export: no lock, run artifact, model provider or news-seen state.
  if (command.jobType === "ticker-check") {
    const result = await runTickerCheck({
      symbols: command.symbols,
      days: command.days,
      sourceOptions: config.sourceOptions,
      apeWisdomFilter: config.alphaSearchOptions.apeWisdomFilter,
      apeWisdomPageLimit: config.alphaSearchOptions.apeWisdomBriefPageLimit,
      now: now(),
      fetchImpl: dependencies.fetchImpl ?? fetch,
      producer: readExportProducer(),
      // One ApeWisdom retry only: a dead host still fails inside the caller's 60 s deadline.
      retryDelaysMs: [],
      apeWisdomRetryDelaysMs: [1000],
    });
    return JSON.stringify(result);
  }

  if (command.jobType === "score") {
    const result = await locked(async () => {
      const scored = await runScore(config.dataDir, now(), {
        ...scorePassOptions(config.sourceOptions),
        ...(command.force === true ? { force: true } : {}),
      });
      await writeCalibration(config.dataDir);
      await updateRunArtifactIndex(
        config.dataDir,
        scored.touchedRunDirs,
        dependencies,
        config.indexOptions?.dbPath,
      );
      return scored;
    });
    return `Score pass complete: ${String(result.scored)} run(s) scored, ${String(result.skipped)} skipped`;
  }

  if (command.jobType === "score-repair") {
    const repair = () =>
      (dependencies.repairScore ?? repairScore)(config.dataDir, {
        runId: command.runId,
        predictionId: command.predictionId,
        apply: command.apply,
        now: now(),
        options: scorePassOptions(config.sourceOptions),
      });
    // A dry run reads only, so it takes no lock: even the lock file would be a write.
    const result = command.apply
      ? await locked(async () => {
          const repaired = await repair();
          if (repaired.repaired !== undefined) {
            await updateRunArtifactIndex(
              config.dataDir,
              [repaired.runDir],
              dependencies,
              config.indexOptions?.dbPath,
            );
            await writeCalibration(config.dataDir);
          }
          return repaired;
        })
      : await repair();
    return renderScoreRepair(result, command.apply);
  }

  if (command.jobType === "calibration") {
    const summary = await locked(() => writeCalibration(config.dataDir));
    return summary !== null
      ? renderCalibrationConsole(summary)
      : "Calibration summary not written: no resolved predictions found";
  }

  if (command.jobType === "cache-prune") {
    const result = await pruneCache({
      dir: config.sourceOptions.cacheDir ?? "data/cache",
      now: new Date(),
      rawRetentionDays: 30,
      closeRetentionDays: 365,
    });
    return `Cache prune complete: ${String(result.rawDaysPruned)} raw day(s), ${String(result.closeFilesPruned)} close file(s) pruned`;
  }

  if (command.jobType === "provider-health") {
    const result = await locked(() => writeProviderHealthSummary(config.dataDir));
    return `Provider health written to ${result.markdownPath}`;
  }

  if (command.jobType === "history-rebuild") {
    const result = await locked(() =>
      (dependencies.rebuildHistoryArtifacts ?? rebuildHistoryArtifacts)(config.dataDir, now()),
    );
    return `History rebuilt: ${String(result.sourceRunCount)} run(s), ${String(
      result.instrumentCount,
    )} instrument timeline(s), ${String(result.malformedRunCount)} malformed`;
  }

  if (command.jobType === "index-rebuild") {
    const result = await locked(() =>
      (dependencies.rebuildRunArtifactIndex ?? rebuildRunArtifactIndex)(
        config.dataDir,
        config.indexOptions?.dbPath === undefined ? {} : { dbPath: config.indexOptions.dbPath },
      ),
    );
    return `Index rebuilt: ${String(result.sourceRunCount)} run(s), ${String(
      result.malformedRunCount,
    )} malformed, ${String(result.artifactFileCount)} file(s), ${String(
      result.searchEntryCount,
    )} search entries`;
  }

  if (command.jobType === "history-search") {
    await locked(() =>
      rebuildHistoryArtifactsIfStale(
        config.dataDir,
        now(),
        dependencies.rebuildHistoryArtifacts ?? rebuildHistoryArtifacts,
      ),
    );
    const results = await (dependencies.searchHistoryIndex ?? searchHistoryIndex)(config.dataDir, {
      query: command.query,
      ...(command.symbol !== undefined ? { symbol: command.symbol } : {}),
      ...(command.assetClass !== undefined ? { assetClass: command.assetClass } : {}),
      ...(command.sourceJobType !== undefined ? { jobType: command.sourceJobType } : {}),
      ...(command.from !== undefined ? { from: command.from } : {}),
      ...(command.to !== undefined ? { to: command.to } : {}),
      ...(command.section !== undefined ? { section: command.section } : {}),
      ...(command.provider !== undefined ? { provider: command.provider } : {}),
      ...(command.limit !== undefined ? { limit: command.limit } : {}),
    });
    return renderSearchResults(results);
  }

  if (command.jobType === "history-thesis-delta") {
    await locked(() =>
      rebuildHistoryArtifactsIfStale(
        config.dataDir,
        now(),
        dependencies.rebuildHistoryArtifacts ?? rebuildHistoryArtifacts,
      ),
    );
    const provider = command.narrative
      ? (dependencies.createProvider ?? createProvider)(config)
      : undefined;
    const synthesisReasoningEffort =
      config.provider === "codex"
        ? config.codexSynthesisReasoningEffort
        : config.synthesisReasoningEffort;
    const delta = await (dependencies.buildThesisDelta ?? buildThesisDelta)({
      dataDir: config.dataDir,
      symbol: command.symbol,
      assetClass: command.assetClass,
      ...(command.since !== undefined ? { since: command.since } : {}),
      ...(command.to !== undefined ? { to: command.to } : {}),
      narrative: command.narrative,
      ...(provider !== undefined
        ? {
            provider,
            model: config.synthesisModel,
            ...(synthesisReasoningEffort !== undefined
              ? { modelParams: { reasoningEffort: synthesisReasoningEffort } }
              : {}),
          }
        : {}),
      now: now(),
    });
    return renderThesisDelta(delta);
  }

  if (command.jobType === "forecast-grid") {
    const plan = planForecastGrid(config.dataDir, command.watchlist);
    if (!command.yes) {
      return renderForecastGridDryRun(plan, config);
    }
    await assertRunStagingUsable(config.dataDir);
    const runDir = await runForecastGridJob({
      plan,
      config,
      provider: (dependencies.createProvider ?? createProvider)(config),
      ...(dependencies.fetchImpl !== undefined ? { fetchImpl: dependencies.fetchImpl } : {}),
      now: now(),
    });
    await locked(() =>
      updateRunArtifactIndex(config.dataDir, [runDir], dependencies, config.indexOptions?.dbPath),
    );
    return runDir;
  }

  if (command.jobType === "alpha-search") {
    await assertRunStagingUsable(config.dataDir);
    const invokedAt = now();
    // Only a Codex thesis step constructs a provider; its timeout kills the child at the step deadline.
    const thesisProvider =
      (command.theses ?? 0) > 0 && config.provider === "codex"
        ? (dependencies.createProvider ?? createProvider)({
            ...config,
            modelTimeoutMs: Math.min(config.modelTimeoutMs, LEAD_THESES_DEADLINE_MS),
          })
        : undefined;
    const result = await withRunCapture(
      {
        command,
        config,
        provider: thesisProvider ?? {
          name: "alpha-search",
          generate: () => Promise.reject(new Error("alpha-search makes no model calls")),
        },
        now: invokedAt,
        ...(dependencies.fetchImpl !== undefined ? { fetchImpl: dependencies.fetchImpl } : {}),
      },
      (runtime) =>
        (dependencies.runAlphaSearchWorkflow ?? runAlphaSearchWorkflow)({
          command,
          config,
          now: invokedAt,
          fetchImpl: runtime.fetchImpl,
          provider: runtime.provider,
        }),
    );
    progress("updating run artifact index");
    await locked(() =>
      updateRunArtifactIndex(
        config.dataDir,
        [result.artifacts.runDir],
        dependencies,
        config.indexOptions?.dbPath,
      ),
    );
    emitRunQualitySummary(() => renderAlphaSearchAnalyticsConsole(result.analytics));
    return result.artifacts.runDir;
  }

  // Best-effort pre-run score pass: resolve predictions that became scorable
  // Since the last run so the orchestrator's calibration-context refresh sees
  // Them. Failures log to stderr; the post-run pass remains the safety net.
  await assertRunStagingUsable(config.dataDir);
  progress(`provider ${config.provider}; pre-run score pass`);
  await locked(async () => {
    const preRunScoreResult = await runScore(
      config.dataDir,
      now(),
      scorePassOptions(config.sourceOptions),
    ).catch((error: unknown) => {
      process.stderr.write(
        `Pre-run score pass failed: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    });
    // A rejected parallel pass may already have changed mutable sidecars, so an
    // Empty update still runs the stale-index repair path.
    if (preRunScoreResult === undefined || preRunScoreResult.touchedRunDirs.length > 0) {
      await updateRunArtifactIndex(
        config.dataDir,
        preRunScoreResult?.touchedRunDirs ?? [],
        dependencies,
        config.indexOptions?.dbPath,
      );
    }
  });

  const provider = (dependencies.createProvider ?? createProvider)(config);
  const rawResearchCommand = asResearchCommand(command);
  const resolvedSubject = resolveResearchSubject(rawResearchCommand);
  emitUnresolvedResearchSubjectGuidance(resolvedSubject);
  const researchCommand = commandWithResolvedResearchSubject(rawResearchCommand, resolvedSubject);
  const invokedAt = now();
  const result = await (async () => {
    try {
      return researchCommand.jobType === "equity" &&
        researchCommand.assetClass === "equity" &&
        researchCommand.depth === "deep"
        ? await (dependencies.runDeepEquity ?? runDeepEquity)(
            { command: researchCommand, config, now: invokedAt },
            {
              provider,
              ...(dependencies.collectSources !== undefined
                ? { collectSources: dependencies.collectSources }
                : {}),
              ...(dependencies.persistResearchJob !== undefined
                ? { persistResearchJob: dependencies.persistResearchJob }
                : {}),
            },
          )
        : await runStandardResearch({
            command: researchCommand,
            config,
            provider,
            ...(resolvedSubject !== undefined ? { resolvedSubject } : {}),
            invokedAt,
            dependencies,
          });
    } catch (error: unknown) {
      if (
        (isFinalSynthesisRejectedError(error) || error instanceof PostSynthesisError) &&
        error.runDir !== undefined
      ) {
        progress("updating run artifact index");
        const failedRunDir = error.runDir;
        await locked(() =>
          updateRunArtifactIndex(
            config.dataDir,
            [failedRunDir],
            dependencies,
            config.indexOptions?.dbPath,
          ),
        );
        const failureFile = await readJsonFile(join(error.runDir, RUN_ARTIFACT_FILES.failure));
        const runId =
          failureFile.status === "ok" && isRecord(failureFile.value)
            ? (readStringVerbatim(failureFile.value, "runId") ?? basename(error.runDir))
            : basename(error.runDir);
        const ledger = await readRunSubsystemOutcomesFromDisk(error.runDir, runId);
        try {
          const subsystemLine =
            ledger.status === "ok"
              ? renderSubsystemOutcomeConsoleLine(rollupSubsystemOutcomes(ledger.outcomes))
              : `  Subsystem outcomes: status=${ledger.status}`;
          process.stderr.write(`Run failed; diagnostics at ${error.runDir}\n${subsystemLine}\n`);
        } catch {
          // The validator error remains authoritative if stderr is unavailable.
        }
      }
      throw error;
    }
  })();

  await locked(async () => {
    progress("updating run artifact index");
    await updateRunArtifactIndex(
      config.dataDir,
      [result.artifacts.runDir],
      dependencies,
      config.indexOptions?.dbPath,
    );
    progress("post-run score pass");
    const scoreResult = await runScore(
      config.dataDir,
      now(),
      scorePassOptions(config.sourceOptions),
    ).catch((error: unknown) => {
      process.stderr.write(
        `Score pass failed: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    });
    if (scoreResult !== undefined) {
      progress("building calibration summary");
      await writeCalibration(config.dataDir).catch((error: unknown) => {
        process.stderr.write(
          `Calibration build failed: ${error instanceof Error ? error.message : String(error)}\n`,
        );
      });
    }
    progress("updating run artifact index");
    await updateRunArtifactIndex(
      config.dataDir,
      scoreResult?.touchedRunDirs ?? [],
      dependencies,
      config.indexOptions?.dbPath,
    );
  });

  progress(`run complete: ${result.artifacts.runDir}`);
  emitRunQualitySummary(() => renderRunAnalyticsConsole(result.analytics));

  return result.artifacts.runDir;
}

async function runStandardResearch(input: {
  readonly command: ResearchCommand;
  readonly config: AppConfig;
  readonly provider: ModelProvider;
  readonly resolvedSubject?: ResolvedResearchSubject;
  readonly invokedAt: Date;
  readonly dependencies: RunCliDependencies;
}) {
  return withRunCapture(
    {
      command: input.command,
      config: input.config,
      provider: input.provider,
      now: input.invokedAt,
    },
    async (runtime) => {
      const sourcePlan = buildSourcePlan(
        input.command,
        input.invokedAt.toISOString(),
        input.resolvedSubject,
      );
      const collectedSources = await (input.dependencies.collectSources ?? collectSources)(
        input.command,
        input.config.sourceOptions,
        {
          now: input.invokedAt,
          fetchImpl: runtime.fetchImpl,
          ...(input.resolvedSubject !== undefined
            ? { resolvedSubject: input.resolvedSubject }
            : {}),
          ...(input.config.taggedZeroDebtDisabled === true ? { taggedZeroDebtDisabled: true } : {}),
          ...(input.config.webGatherDisabled ? { webGatherDisabled: true } : {}),
          ...(input.config.extensionShortTermInvestmentsDisabled === true
            ? { extensionShortTermInvestmentsDisabled: true }
            : {}),
          peerUniverse: peerUniverseSeam({
            provider: runtime.provider,
            model: input.config.quickModel,
            cachePath:
              input.config.sourceOptions.peerUniverseLearnedPath ??
              defaultPeerUniverseLearnedPath(input.config.dataDir),
            ...(input.config.sourceOptions.peerUniverseTtlDays !== undefined
              ? { ttlDays: input.config.sourceOptions.peerUniverseTtlDays }
              : {}),
          }),
        },
      );
      return (input.dependencies.persistResearchJob ?? persistResearchJob)({
        command: input.command,
        config: input.config,
        provider: runtime.provider,
        collectedSources,
        sourcePlan,
        ...runtime.codeState,
        sourceFetchImpl: runtime.fetchImpl,
        now: input.invokedAt,
      });
    },
  );
}

function asResearchCommand(command: ReturnType<typeof parseArgs>): ResearchCommand {
  if (isResearchCommand(command)) {
    return command;
  }

  throw new Error(`Unsupported research command: ${command.jobType}`);
}
