import {
  runTypeFixedAssetClass,
  runTypeProducesSynthesisReport,
  runTypeSupportsAsset,
  runTypeSupportsDepth,
} from "../domain/run-types";
import {
  ASSET_CLASSES,
  isInstrumentJobType,
  type AssetClass,
  type Depth,
  type InstrumentJobType,
  type JobType,
  type LegacyMarketUpdateJobType,
} from "../domain/job-type";
import type { HistorySection } from "../history/artifacts";
import { isRecord, readStringVerbatim } from "../guards";

export interface MarketOverviewCommand {
  readonly jobType: "market-overview";
  readonly assetClass: AssetClass;
  readonly depth: Depth;
  readonly horizonTradingDays: number;
  readonly prompt?: string;
  readonly legacyAlias?: LegacyMarketUpdateJobType;
}

export interface InstrumentCommand {
  readonly jobType: InstrumentJobType;
  readonly assetClass: AssetClass;
  readonly symbol: string;
  readonly depth: Depth;
}

export interface AlphaSearchCommand {
  readonly jobType: "alpha-search";
  readonly assetClass: "equity";
  readonly depth: Depth;
  readonly universeFile?: string;
  readonly theses?: number;
}

export interface ResearchSubjectCommand {
  readonly jobType: "research";
  readonly assetClass: "equity";
  readonly subject: string;
  readonly subjectKey?: string;
  readonly predictionProxySymbol?: string;
  readonly depth: Depth;
}

interface ScoreCommand {
  readonly jobType: "score";
  readonly force?: true;
}

export interface ScoreRepairCommand {
  readonly jobType: "score-repair";
  readonly runId: string;
  readonly predictionId: string;
  readonly apply: boolean;
}

interface CalibrationCommand {
  readonly jobType: "calibration";
}

interface CachePruneCommand {
  readonly jobType: "cache-prune";
}

interface ProviderHealthCommand {
  readonly jobType: "provider-health";
}

export interface HistoryRebuildCommand {
  readonly jobType: "history-rebuild";
}

export interface IndexRebuildCommand {
  readonly jobType: "index-rebuild";
}

export interface HistorySearchCommand {
  readonly jobType: "history-search";
  readonly query: string;
  readonly symbol?: string;
  readonly assetClass?: AssetClass;
  readonly sourceJobType?: JobType;
  readonly from?: string;
  readonly to?: string;
  readonly section?: HistorySection;
  readonly provider?: string;
  readonly limit?: number;
}

export interface ForecastGridCommand {
  readonly jobType: "forecast-grid";
  readonly watchlist: string;
  readonly yes: boolean;
}

export interface TickerCheckCommand {
  readonly jobType: "ticker-check";
  readonly symbols: readonly string[];
  readonly days: number;
}

export interface HistoryThesisDeltaCommand {
  readonly jobType: "history-thesis-delta";
  readonly symbol: string;
  readonly assetClass: AssetClass;
  readonly since?: string;
  readonly to?: string;
  readonly narrative: boolean;
}

export type ResearchCommand = MarketOverviewCommand | InstrumentCommand | ResearchSubjectCommand;
export type CliCommand =
  | ResearchCommand
  | AlphaSearchCommand
  | ForecastGridCommand
  | ScoreCommand
  | ScoreRepairCommand
  | CalibrationCommand
  | CachePruneCommand
  | ProviderHealthCommand
  | HistoryRebuildCommand
  | IndexRebuildCommand
  | HistorySearchCommand
  | HistoryThesisDeltaCommand
  | TickerCheckCommand;

// Narrows a command to a single-instrument (equity / crypto) run, exposing `symbol`.
export function isInstrumentCommand(command: ResearchCommand): command is InstrumentCommand {
  return isInstrumentJobType(command.jobType);
}

// Narrows any CLI command to a synthesis-report research run (every research
// Job type except alpha-search, which produces a screening candidate list).
export function isResearchCommand(command: CliCommand): command is ResearchCommand {
  return runTypeProducesSynthesisReport(command.jobType);
}

export const ASSET_CLASS_OPTIONS = ASSET_CLASSES;
export const DEPTH_OPTIONS = ["brief", "deep"] as const;

export const CONSOLE_JOB_TYPES = [
  "daily",
  "weekly",
  "market-overview",
  "equity",
  "crypto",
  "research",
  "alpha-search",
  "score",
  "calibration",
  "cache-prune",
  "provider-health",
] as const;
export const SEARCH_JOB_TYPE_OPTIONS = [
  "",
  "market-overview",
  "daily",
  "weekly",
  "equity",
  "crypto",
  "alpha-search",
  "research",
] as const;

export const USAGE =
  "Usage: market-bot market-overview --asset equity|crypto [--horizon trading-days] [--deep] [prompt] | market-bot daily --asset equity|crypto [--deep] | market-bot weekly --asset equity|crypto [--deep] | market-bot equity <symbol> [--deep] | market-bot crypto <symbol> [--deep] | market-bot research <subject> | market-bot alpha-search --asset equity [--deep] [--universe <file> [--theses 0-8]] | market-bot forecast-grid --watchlist <name> [--yes] | market-bot score [--force] | market-bot score repair --run <run-id> --prediction <id> [--apply] | market-bot calibration | market-bot cache prune | market-bot provider-health | market-bot index rebuild | market-bot history rebuild | market-bot history search --query <text> | market-bot history thesis-delta <symbol> [--asset equity|crypto] [--since <date|run-id>] [--to <date|run-id>] [--narrative] | market-bot ticker-check --symbols <A,B,...> [--days 1-30]";

function readPositiveIntegerString(
  record: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = record[key];
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return String(value);
  }
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function readAssetClass(value: string | undefined): AssetClass {
  if (value === "equity" || value === "crypto") {
    return value;
  }

  throw new Error("Expected assetClass equity|crypto");
}

function fixedAssetArg(jobType: string): readonly string[] {
  const assetClass = runTypeFixedAssetClass(jobType);
  return assetClass === undefined ? [] : ["--asset", assetClass];
}

function readDepth(value: string | undefined): Depth {
  if (value === undefined || value === "brief") {
    return "brief";
  }

  if (value === "deep") {
    return "deep";
  }

  throw new Error("Expected depth brief|deep");
}

function depthArg(depth: Depth): readonly string[] {
  return depth === "deep" ? ["--deep"] : [];
}

export function jobSupportsAsset(jobType: string): boolean {
  return runTypeSupportsAsset(jobType);
}

export function jobSupportsDepth(jobType: string): boolean {
  return runTypeSupportsDepth(jobType);
}

export function commandLabel(command: CliCommand): string {
  if (
    command.jobType === "score" ||
    command.jobType === "calibration" ||
    command.jobType === "cache-prune" ||
    command.jobType === "provider-health" ||
    command.jobType === "history-rebuild" ||
    command.jobType === "index-rebuild"
  ) {
    return command.jobType;
  }
  if (command.jobType === "score-repair") {
    return `score repair ${command.runId} ${command.predictionId}${command.apply ? " apply" : ""}`;
  }
  if (command.jobType === "forecast-grid") {
    return `forecast-grid ${command.watchlist}${command.yes ? "" : " dry-run"}`;
  }
  if (command.jobType === "history-search") {
    return `history search ${command.query}`;
  }
  if (command.jobType === "ticker-check") {
    return `ticker-check ${command.symbols.join(",")} ${String(command.days)}d`;
  }
  if (command.jobType === "history-thesis-delta") {
    return `history thesis-delta ${command.assetClass}:${command.symbol}`;
  }
  const depthSuffix = command.depth === "deep" ? " deep" : "";
  if (command.jobType === "equity" || command.jobType === "crypto") {
    return `${command.jobType} ${command.symbol}${depthSuffix}`;
  }
  if (command.jobType === "market-overview") {
    const alias = command.legacyAlias === undefined ? "market-overview" : command.legacyAlias;
    return `${alias} ${command.assetClass} ${String(command.horizonTradingDays)}d${depthSuffix}`;
  }
  if (command.jobType === "research") {
    return `research ${command.subject}`;
  }
  if (command.jobType === "alpha-search") {
    return `alpha-search ${command.assetClass}${depthSuffix}`;
  }

  throw new Error(`Unsupported command label for job type ${command.jobType}`);
}

// Always-printed run banner, independent of the progress level.
export function commandBanner(command: CliCommand): string {
  if (command.jobType === "forecast-grid") {
    return command.yes
      ? `Running forecast-grid for watchlist "${command.watchlist}"`
      : `Planning forecast-grid for watchlist "${command.watchlist}" (dry run, no spend)`;
  }
  if (command.jobType === "history-search") {
    return `Running history search for "${command.query}"`;
  }
  if (command.jobType === "history-thesis-delta") {
    return `Running history thesis-delta for ${command.assetClass}:${command.symbol}`;
  }
  if (command.jobType === "equity" || command.jobType === "crypto") {
    return `Running ${command.depth} ${command.jobType} run for ${command.symbol}`;
  }
  if (command.jobType === "research") {
    return `Running ${command.depth} research run for ${command.subject}`;
  }
  if (command.jobType === "market-overview") {
    const alias = command.legacyAlias ?? "market-overview";
    return `Running ${command.depth} ${alias} run for ${command.assetClass} over ${String(
      command.horizonTradingDays,
    )} trading day(s)`;
  }
  if (command.jobType === "alpha-search") {
    return `Running ${command.depth} alpha-search run for ${command.assetClass}`;
  }

  return `Running ${commandLabel(command)}`;
}

export function jobRequestArgv(value: unknown): readonly string[] {
  if (!isRecord(value)) {
    throw new Error("Job request must be an object");
  }

  const jobType = readStringVerbatim(value, "jobType");
  if (jobType === "market-overview") {
    const assetClass = readAssetClass(readStringVerbatim(value, "assetClass"));
    const horizon = readPositiveIntegerString(value, "horizonTradingDays");
    return [
      "market-overview",
      "--asset",
      assetClass,
      ...(horizon !== undefined ? ["--horizon", horizon] : []),
      ...depthArg(readDepth(readStringVerbatim(value, "depth"))),
    ];
  }

  if (jobType === "daily" || jobType === "weekly") {
    const assetClass = readAssetClass(readStringVerbatim(value, "assetClass"));
    return [
      jobType,
      "--asset",
      assetClass,
      ...depthArg(readDepth(readStringVerbatim(value, "depth"))),
    ];
  }

  if (jobType === "equity" || jobType === "crypto") {
    const symbol = readStringVerbatim(value, "symbol");
    if (symbol === undefined || symbol.trim() === "") {
      throw new Error(`Expected ${jobType} symbol`);
    }

    return [jobType, symbol, ...depthArg(readDepth(readStringVerbatim(value, "depth")))];
  }

  if (jobType === "alpha-search") {
    return [
      "alpha-search",
      ...fixedAssetArg(jobType),
      ...depthArg(readDepth(readStringVerbatim(value, "depth"))),
    ];
  }

  if (jobType === "research") {
    const subject = readStringVerbatim(value, "subject")?.trim();
    if (subject === undefined || subject === "") {
      throw new Error("Expected research subject");
    }

    return ["research", ...subject.split(/\s+/u)];
  }

  if (jobType === "score" || jobType === "calibration" || jobType === "provider-health") {
    return [jobType];
  }

  if (jobType === "cache-prune") {
    return ["cache", "prune"];
  }

  throw new Error("Unsupported job type");
}
