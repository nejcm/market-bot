import type { AssetClass, Depth } from "../domain/job-type";
import { isResearchJobType, runTypeFixedAssetClass } from "../domain/run-types";
import { createInstrument } from "../domain/instrument";
import { LISTED_SYMBOL_RE } from "../config/shared";
import { HISTORY_SECTIONS, type HistorySection } from "../history/sections";
import {
  commandBanner,
  commandLabel,
  isInstrumentCommand,
  isResearchCommand,
  USAGE,
  type CliCommand,
  type ForecastGridCommand,
  type HistoryRebuildCommand,
  type HistorySearchCommand,
  type HistoryThesisDeltaCommand,
  type IndexRebuildCommand,
  type MarketOverviewCommand,
  type ResearchSubjectCommand,
  type ScoreRepairCommand,
  type TickerCheckCommand,
} from "./job-registry";

export { commandBanner, commandLabel, isInstrumentCommand, isResearchCommand };
export type {
  AlphaSearchCommand,
  CliCommand,
  MarketOverviewCommand,
  InstrumentCommand,
  ResearchCommand,
} from "./job-registry";

function parseAsset(value: string | undefined): AssetClass {
  if (value === "equity" || value === "crypto") {
    return value;
  }

  throw new Error("Expected --asset equity|crypto");
}

function readFlagValue(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) {
    return undefined;
  }

  const value = args[index + 1];
  if (value === undefined || value.startsWith("--")) {
    throw new Error(`Expected value after ${flag}`);
  }

  return value;
}

function readDepth(args: readonly string[]): Depth {
  return args.includes("--deep") ? "deep" : "brief";
}

function readOptionalAsset(value: string | undefined): AssetClass | undefined {
  return value === undefined ? undefined : parseAsset(value);
}

function parseFixedAsset(jobType: string, value: string | undefined): AssetClass {
  const fixed = runTypeFixedAssetClass(jobType);
  const asset = parseAsset(value);
  if (fixed !== undefined && asset !== fixed) {
    throw new Error(`${jobType} supports only --asset ${fixed} in V1`);
  }
  return asset;
}

function readLimit(value: string | undefined): number | undefined {
  if (value === undefined) {
    return;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error("Expected positive integer after --limit");
  }
  return parsed;
}

function readHorizon(value: string | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 20) {
    throw new Error("Expected --horizon integer 1-20");
  }
  return parsed;
}

function readPromptPositionals(
  args: readonly string[],
  allowedFlags: ReadonlySet<string>,
): string | undefined {
  const positionals: string[] = [];
  for (let index = 1; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === undefined) {
      continue;
    }
    if (!arg.startsWith("--")) {
      positionals.push(arg);
      continue;
    }
    if (!allowedFlags.has(arg)) {
      throw new Error(`Unknown flag: ${arg}`);
    }
    if (arg !== "--deep") {
      index += 1;
    }
  }
  const prompt = positionals.join(" ").trim();
  return prompt === "" ? undefined : prompt;
}

function parseMarketOverviewArgs(
  command: "market-overview" | "daily" | "weekly",
  args: readonly string[],
): MarketOverviewCommand {
  const defaultHorizon = command === "daily" ? 5 : 15;
  const allowedFlags =
    command === "market-overview"
      ? new Set(["--asset", "--deep", "--horizon"])
      : new Set(["--asset", "--deep"]);
  const prompt = readPromptPositionals(args, allowedFlags);
  return {
    jobType: "market-overview",
    assetClass: parseAsset(readFlagValue(args, "--asset")),
    depth: readDepth(args),
    horizonTradingDays: readHorizon(readFlagValue(args, "--horizon"), defaultHorizon),
    ...(prompt !== undefined ? { prompt } : {}),
    ...(command === "daily" || command === "weekly" ? { legacyAlias: command } : {}),
  };
}

function parseResearchArgs(args: readonly string[]): ResearchSubjectCommand {
  const subject = readPromptPositionals(args, new Set());
  if (subject === undefined) {
    throw new Error("Expected subject for research command");
  }

  return {
    jobType: "research",
    assetClass: "equity",
    subject,
    depth: "deep",
  };
}

function readSection(value: string | undefined): HistorySection | undefined {
  if (value === undefined) {
    return;
  }
  if (!(HISTORY_SECTIONS as readonly string[]).includes(value)) {
    throw new Error(`Expected --section ${HISTORY_SECTIONS.join("|")}`);
  }
  return value as HistorySection;
}

// Boolean flags stand alone; any other allowed flag consumes the next arg as its value.
const BOOLEAN_FLAGS: ReadonlySet<string> = new Set(["--deep", "--narrative", "--apply", "--yes"]);

function rejectUnknownHistoryArgs(
  args: readonly string[],
  allowedFlags: ReadonlySet<string>,
): void {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === undefined) {
      continue;
    }
    if (!arg.startsWith("--")) {
      throw new Error(`Unexpected argument: ${arg}`);
    }
    if (!allowedFlags.has(arg)) {
      throw new Error(`Unknown flag: ${arg}`);
    }
    if (!BOOLEAN_FLAGS.has(arg)) {
      index += 1;
    }
  }
}

function rejectUnknownArgs(
  args: readonly string[],
  allowedPositionals: number,
  allowedFlags: ReadonlySet<string>,
): void {
  for (let index = allowedPositionals; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === undefined) {
      continue;
    }

    if (!arg.startsWith("--")) {
      throw new Error(`Unexpected argument: ${arg}`);
    }

    if (!allowedFlags.has(arg)) {
      throw new Error(`Unknown flag: ${arg}`);
    }

    if (!BOOLEAN_FLAGS.has(arg)) {
      index += 1;
    }
  }
}

const TICKER_CHECK_MAX_SYMBOLS = 50;
const ALPHA_SEARCH_MAX_THESES = 8;
const TICKER_CHECK_MAX_DAYS = 30;
const TICKER_CHECK_DEFAULT_DAYS = 7;

function parseTickerCheckArgs(args: readonly string[]): TickerCheckCommand {
  rejectUnknownArgs(args, 1, new Set(["--symbols", "--days"]));
  const rawSymbols = readFlagValue(args, "--symbols");
  if (rawSymbols === undefined) {
    throw new Error("ticker-check requires --symbols <A,B,...>");
  }
  const symbols = [...new Set(rawSymbols.split(",").map((symbol) => symbol.trim().toUpperCase()))];
  if (symbols.some((symbol) => !LISTED_SYMBOL_RE.test(symbol))) {
    throw new Error("Expected --symbols as comma-separated listed symbols");
  }
  if (symbols.length > TICKER_CHECK_MAX_SYMBOLS) {
    throw new Error(`Expected at most ${String(TICKER_CHECK_MAX_SYMBOLS)} --symbols`);
  }
  const rawDays = readFlagValue(args, "--days");
  const days = rawDays === undefined ? TICKER_CHECK_DEFAULT_DAYS : Number(rawDays);
  if (!Number.isInteger(days) || days < 1 || days > TICKER_CHECK_MAX_DAYS) {
    throw new Error(`Expected --days integer 1-${String(TICKER_CHECK_MAX_DAYS)}`);
  }
  return { jobType: "ticker-check", symbols, days };
}

export function parseArgs(args: readonly string[]): CliCommand {
  const [command, maybeSymbol] = args;

  if (command === "market-overview" || command === "daily" || command === "weekly") {
    return parseMarketOverviewArgs(command, args);
  }

  if (command === "equity" || command === "crypto") {
    rejectUnknownArgs(args, 2, new Set(["--deep"]));

    if (maybeSymbol === undefined || maybeSymbol.startsWith("--")) {
      throw new Error(`Expected symbol for ${command} command`);
    }

    const instrument = createInstrument(maybeSymbol, command);

    return {
      jobType: command,
      assetClass: command,
      symbol: instrument.symbol,
      depth: readDepth(args),
    };
  }

  if (command === "alpha-search") {
    rejectUnknownArgs(args, 1, new Set(["--asset", "--deep", "--universe", "--theses"]));
    const assetClass = parseFixedAsset(command, readFlagValue(args, "--asset"));
    if (assetClass !== "equity") {
      throw new Error("alpha-search supports only --asset equity in V1");
    }
    const universeFile = readFlagValue(args, "--universe");
    const rawTheses = readFlagValue(args, "--theses");
    const theses = rawTheses === undefined ? undefined : Number(rawTheses);
    if (
      theses !== undefined &&
      (!/^\d+$/u.test(rawTheses ?? "") || theses > ALPHA_SEARCH_MAX_THESES)
    ) {
      throw new Error(`Expected --theses integer 0-${String(ALPHA_SEARCH_MAX_THESES)}`);
    }
    if (theses !== undefined && universeFile === undefined) {
      throw new Error("--theses requires --universe");
    }

    return {
      jobType: "alpha-search",
      assetClass,
      depth: readDepth(args),
      ...(universeFile !== undefined ? { universeFile } : {}),
      ...(theses !== undefined ? { theses } : {}),
    };
  }

  if (command === "research") {
    return parseResearchArgs(args);
  }

  if (command === "score" && maybeSymbol === "repair") {
    rejectUnknownArgs(args, 2, new Set(["--run", "--prediction", "--apply"]));
    const runId = readFlagValue(args, "--run");
    const predictionId = readFlagValue(args, "--prediction");
    if (runId === undefined || predictionId === undefined) {
      throw new Error("score repair requires --run <run-id> and --prediction <id>");
    }
    return {
      jobType: "score-repair",
      runId,
      predictionId,
      apply: args.includes("--apply"),
    } satisfies ScoreRepairCommand;
  }

  if (command === "score") {
    rejectUnknownArgs(args, 1, new Set(["--force"]));
    return args.includes("--force") ? { jobType: "score", force: true } : { jobType: "score" };
  }

  if (command === "forecast-grid") {
    rejectUnknownArgs(args, 1, new Set(["--watchlist", "--yes"]));
    const watchlist = readFlagValue(args, "--watchlist");
    if (watchlist === undefined) {
      throw new Error("forecast-grid requires --watchlist <name>");
    }
    return {
      jobType: "forecast-grid",
      watchlist,
      yes: args.includes("--yes"),
    } satisfies ForecastGridCommand;
  }

  if (command === "ticker-check") {
    return parseTickerCheckArgs(args);
  }

  if (command === "calibration") {
    return { jobType: "calibration" };
  }

  if (command === "cache" && maybeSymbol === "prune" && args.length === 2) {
    return { jobType: "cache-prune" };
  }

  if (command === "provider-health" && args.length === 1) {
    return { jobType: "provider-health" };
  }

  if (command === "index" && maybeSymbol === "rebuild" && args.length === 2) {
    return { jobType: "index-rebuild" } satisfies IndexRebuildCommand;
  }

  if (command === "history" && maybeSymbol === "rebuild" && args.length === 2) {
    return { jobType: "history-rebuild" } satisfies HistoryRebuildCommand;
  }

  if (command === "history" && maybeSymbol === "search") {
    rejectUnknownHistoryArgs(
      args.slice(2),
      new Set([
        "--query",
        "--symbol",
        "--asset",
        "--job-type",
        "--from",
        "--to",
        "--section",
        "--provider",
        "--limit",
      ]),
    );
    const query = readFlagValue(args, "--query");
    if (query === undefined || query.trim() === "") {
      throw new Error("Expected --query for history search");
    }
    const symbol = readFlagValue(args, "--symbol");
    const assetClass = readOptionalAsset(readFlagValue(args, "--asset"));
    const jobType = readFlagValue(args, "--job-type");
    const from = readFlagValue(args, "--from");
    const to = readFlagValue(args, "--to");
    const section = readSection(readFlagValue(args, "--section"));
    const provider = readFlagValue(args, "--provider");
    const limit = readLimit(readFlagValue(args, "--limit"));
    if (jobType !== undefined && !isResearchJobType(jobType)) {
      throw new Error(
        "Expected --job-type market-overview|daily|weekly|equity|crypto|alpha-search|research|forecast-grid",
      );
    }
    return {
      jobType: "history-search",
      query,
      ...(symbol !== undefined ? { symbol: symbol.toUpperCase() } : {}),
      ...(assetClass !== undefined ? { assetClass } : {}),
      ...(jobType !== undefined ? { sourceJobType: jobType } : {}),
      ...(from !== undefined ? { from } : {}),
      ...(to !== undefined ? { to } : {}),
      ...(section !== undefined ? { section } : {}),
      ...(provider !== undefined ? { provider } : {}),
      ...(limit !== undefined ? { limit } : {}),
    } satisfies HistorySearchCommand;
  }

  if (command === "history" && maybeSymbol === "thesis-delta") {
    rejectUnknownHistoryArgs(args.slice(3), new Set(["--asset", "--since", "--to", "--narrative"]));
    const symbol = args.at(2);
    if (symbol === undefined || symbol.startsWith("--")) {
      throw new Error("Expected symbol for history thesis-delta");
    }
    const since = readFlagValue(args, "--since");
    const to = readFlagValue(args, "--to");
    return {
      jobType: "history-thesis-delta",
      symbol: symbol.toUpperCase(),
      assetClass: readOptionalAsset(readFlagValue(args, "--asset")) ?? "equity",
      ...(since !== undefined ? { since } : {}),
      ...(to !== undefined ? { to } : {}),
      narrative: args.includes("--narrative"),
    } satisfies HistoryThesisDeltaCommand;
  }

  throw new Error(USAGE);
}
