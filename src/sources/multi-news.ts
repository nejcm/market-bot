import type { Source, SourceGap, SourceProviderAlias } from "../domain/sources";
import { isInstrumentCommand } from "../cli/job-registry";
import { isRepeatFallbackGap, sourceGap } from "../domain/source-gaps";
import { filterSeenNewsSources, NEWS_SEEN_GRACE_MS, newsSeenLane } from "./news-seen";
import { isNewsRelevant, isNewsRelevantByTitleOrSymbol } from "./news-relevance";
import { canonicalizeUrl, normalizeTitle } from "./news-utils";
import { executeWebGatherTool } from "./web-gather-tools";
import type { WebGatherSubject } from "./web-gather-emit";
import {
  type CollectContext,
  type NewsAdapter,
  type NewsCollectionAnalytics,
  type NewsCollectionResult,
  type NewsRelevanceTarget,
} from "./types";
import { yahooNewsAdapter } from "./yahoo-news";
import {
  aggregateModelInputSanitization,
  droppedModelInputItemEntry,
  mergeModelInputSanitization,
  sanitizeModelInputField,
  type ModelInputFieldRole,
  type ModelInputSanitizationAggregateEntry,
} from "./model-input-sanitizer";

const STRUCTURED_ID_RE = /^[\w.:/-]{1,200}$/u;

function validatedNewsUrl(value: string | undefined): string | undefined {
  if (value === undefined || value.length > 2048) {
    return undefined;
  }
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") &&
      url.username === "" &&
      url.password === ""
      ? canonicalizeUrl(value)
      : undefined;
  } catch {
    return undefined;
  }
}

export function sanitizeNewsSource(
  source: Source,
  provider: string,
): { readonly source?: Source; readonly entries: readonly ModelInputSanitizationAggregateEntry[] } {
  if (!STRUCTURED_ID_RE.test(source.id) || !Number.isFinite(Date.parse(source.fetchedAt))) {
    return {
      entries: [
        droppedModelInputItemEntry({
          provider,
          ingress: "news",
          profile: "news",
          fieldRole: "prose",
        }),
      ],
    };
  }
  const values = [
    ["title", source.title],
    ["publisher", source.publisher],
    ["summary", source.summary],
    ["snippet", source.snippet],
  ] as const satisfies readonly [ModelInputFieldRole, string | undefined][];
  const safe = new Map<ModelInputFieldRole, string>();
  const entries = values.flatMap(([fieldRole, value]) => {
    if (value === undefined) {
      return [];
    }
    const profile = fieldRole === "publisher" ? "short-metadata" : "news";
    const sanitized = sanitizeModelInputField(value, {
      provider,
      ingress: "news",
      profile,
      fieldRole,
    });
    if (sanitized.text !== undefined) {
      safe.set(fieldRole, sanitized.text);
    }
    return [sanitized.entry];
  });
  const title = safe.get("title");
  const publisher = safe.get("publisher");
  const summary = safe.get("summary");
  const snippet = safe.get("snippet");
  if (title === undefined && summary === undefined && snippet === undefined) {
    return {
      entries: [
        ...entries,
        droppedModelInputItemEntry({
          provider,
          ingress: "news",
          profile: "news",
          fieldRole: "prose",
        }),
      ],
    };
  }
  const canonicalUrl = validatedNewsUrl(source.url);
  const {
    title: _title,
    publisher: _publisher,
    summary: _summary,
    snippet: _snippet,
    url: _url,
    canonicalUrl: _canonicalUrl,
    providerArticleId: _providerArticleId,
    ...rest
  } = source;
  const providerArticleId =
    source.providerArticleId !== undefined && STRUCTURED_ID_RE.test(source.providerArticleId)
      ? source.providerArticleId
      : undefined;
  return {
    source: {
      ...rest,
      title: title ?? `News item from ${provider}`,
      ...(canonicalUrl !== undefined ? { url: source.url, canonicalUrl } : {}),
      ...(publisher !== undefined ? { publisher } : {}),
      ...(summary !== undefined ? { summary } : {}),
      ...(snippet !== undefined ? { snippet } : {}),
      ...(providerArticleId !== undefined ? { providerArticleId } : {}),
    },
    entries,
  };
}

function aliasFor(source: Source): SourceProviderAlias | undefined {
  if (source.provider === undefined) {
    return undefined;
  }

  return {
    provider: source.provider,
    ...(source.providerArticleId !== undefined
      ? { providerArticleId: source.providerArticleId }
      : {}),
    ...(source.publisher !== undefined ? { publisher: source.publisher } : {}),
    fetchedAt: source.fetchedAt,
    ...(source.rawRef !== undefined ? { rawRef: source.rawRef } : {}),
  };
}

function mergeAliases(
  existing: readonly SourceProviderAlias[] | undefined,
  next: SourceProviderAlias | undefined,
): readonly SourceProviderAlias[] | undefined {
  if (next === undefined) {
    return existing;
  }

  const aliases = existing ?? [];
  const alreadyPresent = aliases.some(
    (alias) =>
      alias.provider === next.provider &&
      alias.providerArticleId === next.providerArticleId &&
      alias.rawRef === next.rawRef,
  );

  return alreadyPresent ? aliases : [...aliases, next];
}

function withCanonical(source: Source): Source {
  const canonicalUrl = source.canonicalUrl ?? canonicalizeUrl(source.url);
  return canonicalUrl !== undefined ? { ...source, canonicalUrl } : source;
}

function withAlias(source: Source): Source {
  const providerAliases = mergeAliases(source.providerAliases, aliasFor(source));
  return providerAliases !== undefined ? { ...source, providerAliases } : source;
}

function mergeSource(existing: Source, source: Source): Source {
  const canonicalUrl = existing.canonicalUrl ?? source.canonicalUrl;
  const summary = existing.summary ?? source.summary;
  const snippet = existing.snippet ?? source.snippet;
  const providerAliases = mergeAliases(existing.providerAliases, aliasFor(source));

  return {
    ...existing,
    ...(canonicalUrl !== undefined ? { canonicalUrl } : {}),
    ...(summary !== undefined ? { summary } : {}),
    ...(snippet !== undefined ? { snippet } : {}),
    ...(providerAliases !== undefined ? { providerAliases } : {}),
  };
}

function registerMergeKeys(
  source: Source,
  index: number,
  indexByCanonical: Map<string, number>,
  indexByTitle: Map<string, number>,
): void {
  if (source.canonicalUrl !== undefined) {
    indexByCanonical.set(source.canonicalUrl, index);
  }
  const normalizedTitle = normalizeTitle(source.title);
  if (normalizedTitle !== undefined) {
    indexByTitle.set(normalizedTitle, index);
  }
}

function dedupeByCanonicalUrlOrTitle(sources: readonly Source[]): readonly Source[] {
  const merged: Source[] = [];
  const indexByCanonical = new Map<string, number>();
  const indexByTitle = new Map<string, number>();

  for (const source of sources.map((item) => withCanonical(item))) {
    const titleKey = normalizeTitle(source.title);
    const existingIndex =
      source.canonicalUrl === undefined ? undefined : indexByCanonical.get(source.canonicalUrl);
    const mergeIndex =
      existingIndex ?? (titleKey === undefined ? undefined : indexByTitle.get(titleKey));

    if (mergeIndex === undefined) {
      registerMergeKeys(source, merged.length, indexByCanonical, indexByTitle);
      merged.push(withAlias(source));
      continue;
    }

    const { [mergeIndex]: existing } = merged;
    if (existing === undefined) {
      continue;
    }

    registerMergeKeys(source, mergeIndex, indexByCanonical, indexByTitle);
    merged[mergeIndex] = mergeSource(existing, source);
  }

  return merged;
}

function fetchedAtMs(source: Source): number {
  const parsed = Date.parse(source.fetchedAt);
  return Number.isFinite(parsed) ? parsed : 0;
}

function relevanceTargets(ctx: CollectContext): readonly NewsRelevanceTarget[] {
  if (!isInstrumentCommand(ctx.command)) {
    return ctx.newsRelevanceTargets ?? [];
  }
  const [target] = ctx.newsRelevanceTargets ?? [];
  return [
    {
      symbol: ctx.command.symbol,
      ...(target?.name !== undefined ? { name: target.name } : {}),
      allowLowercaseSymbolMention: true,
    },
  ];
}

function selectedRelevanceAnalytics(
  command: CollectContext["command"],
  sources: readonly Source[],
  targets: readonly NewsRelevanceTarget[],
): Pick<
  NewsCollectionAnalytics,
  | "selectedRelevantTickerNewsSourceCount"
  | "selectedGenericTickerNewsSourceCount"
  | "selectedRelevantMoverNewsSourceCount"
  | "selectedGenericMoverNewsSourceCount"
> {
  if (targets.length === 0) {
    return {};
  }
  const selectedRelevantCount = sources.filter((source) => isNewsRelevant(source, targets)).length;
  const selectedGenericCount = sources.length - selectedRelevantCount;
  return isInstrumentCommand(command)
    ? {
        selectedRelevantTickerNewsSourceCount: selectedRelevantCount,
        selectedGenericTickerNewsSourceCount: selectedGenericCount,
      }
    : {
        selectedRelevantMoverNewsSourceCount: selectedRelevantCount,
        selectedGenericMoverNewsSourceCount: selectedGenericCount,
      };
}

function relevantNewsCount(
  sources: readonly Source[],
  targets: readonly NewsRelevanceTarget[],
): number {
  return sources.filter((source) => isNewsRelevant(source, targets)).length;
}

function floorEligibleNewsCount(
  sources: readonly Source[],
  targets: readonly NewsRelevanceTarget[],
): number {
  return sources.filter((source) => isNewsRelevantByTitleOrSymbol(source, targets)).length;
}

// Deep runs demand a mostly-relevant slate; the floor is clamped by available relevant sources, so it never invents items.
const DEEP_TICKER_RELEVANCE_RATIO = 0.75;

function tickerRelevanceFloor(
  newsLimit: number,
  depth: CollectContext["command"]["depth"],
): number {
  return depth === "deep"
    ? Math.max(2, Math.floor(newsLimit * DEEP_TICKER_RELEVANCE_RATIO))
    : Math.max(2, Math.ceil(newsLimit / 2));
}

function canonicalUrlOf(source: Source): string | undefined {
  return source.canonicalUrl ?? canonicalizeUrl(source.url);
}

interface RelevantRepeatKeep {
  readonly pool: readonly Source[];
  readonly keptRelevantRepeat: readonly Source[];
  readonly gap: SourceGap | undefined;
}

function keepRelevantSeenSources(args: {
  readonly command: CollectContext["command"];
  readonly dedupedSources: readonly Source[];
  readonly survivors: readonly Source[];
  readonly targets: readonly NewsRelevanceTarget[];
  readonly newsLimit: number;
}): RelevantRepeatKeep {
  const { command, dedupedSources, survivors, targets, newsLimit } = args;
  if (!isInstrumentCommand(command) || targets.length === 0) {
    return { pool: survivors, keptRelevantRepeat: [], gap: undefined };
  }
  const relevantSurvivorCount = floorEligibleNewsCount(survivors, targets);
  const availableRelevantCount = floorEligibleNewsCount(dedupedSources, targets);
  const requiredRelevantCount = Math.min(
    tickerRelevanceFloor(newsLimit, command.depth),
    availableRelevantCount,
    newsLimit,
  );
  const deficit = Math.max(0, requiredRelevantCount - relevantSurvivorCount);
  if (deficit === 0) {
    return { pool: survivors, keptRelevantRepeat: [], gap: undefined };
  }
  const survivorCanonicals = new Set(
    survivors
      .map((source) => canonicalUrlOf(source))
      .filter((value): value is string => value !== undefined),
  );
  const relevantDropped = dedupedSources
    .filter((source) => {
      const canonical = canonicalUrlOf(source);
      return (
        canonical !== undefined &&
        !survivorCanonicals.has(canonical) &&
        isNewsRelevantByTitleOrSymbol(source, targets)
      );
    })
    .toSorted((left, right) => fetchedAtMs(right) - fetchedAtMs(left));
  const kept = relevantDropped.slice(0, deficit);
  if (kept.length === 0) {
    return { pool: survivors, keptRelevantRepeat: [], gap: undefined };
  }
  const lane = newsSeenLane(command);
  const gap = sourceGap({
    source: "news-seen",
    message: `Persistent news dedupe suppressed ${String(relevantDropped.length)} relevant repeat source(s) for ${lane}; kept ${String(kept.length)} relevant repeat fallback(s)`,
    capability: "news",
    cause: "repeat-fallback",
    evidenceQualityImpact: "no-cap",
  });
  return { pool: [...survivors, ...kept], keptRelevantRepeat: kept, gap };
}

function selectRoundRobin(
  sources: readonly Source[],
  limit: number,
  providerOrder: readonly string[],
): readonly Source[] {
  const groups = new Map<string, Source[]>();

  for (const source of sources) {
    const provider = source.provider ?? "unknown";
    groups.set(provider, [...(groups.get(provider) ?? []), source]);
  }

  for (const [provider, group] of groups) {
    groups.set(
      provider,
      group.toSorted((left, right) => fetchedAtMs(right) - fetchedAtMs(left)),
    );
  }

  const selected: Source[] = [];
  const cursors = new Map<string, number>();
  const order = [
    ...providerOrder,
    ...[...groups.keys()].filter((key) => !providerOrder.includes(key)),
  ];

  while (selected.length < limit) {
    let added = false;

    for (const provider of order) {
      const group = groups.get(provider) ?? [];
      const cursor = cursors.get(provider) ?? 0;
      const source = group[cursor];
      if (source === undefined) {
        continue;
      }

      selected.push(source);
      cursors.set(provider, cursor + 1);
      added = true;

      if (selected.length >= limit) {
        break;
      }
    }

    if (!added) {
      break;
    }
  }

  return selected;
}

function selectRelevantFirst(
  sources: readonly Source[],
  limit: number,
  providerOrder: readonly string[],
  targets: readonly NewsRelevanceTarget[],
  command: CollectContext["command"],
): readonly Source[] {
  if (targets.length === 0) {
    return selectRoundRobin(sources, limit, providerOrder);
  }
  const relevant = sources.filter((source) => isNewsRelevant(source, targets));
  const generic = sources.filter((source) => !isNewsRelevant(source, targets));
  // Floor-eligible matches lead only for instrument runs, where selection must keep the relevance floor.
  const tiers = isInstrumentCommand(command)
    ? [
        relevant.filter((source) => isNewsRelevantByTitleOrSymbol(source, targets)),
        relevant.filter((source) => !isNewsRelevantByTitleOrSymbol(source, targets)),
        generic,
      ]
    : [relevant, generic];
  const selected: Source[] = [];
  for (const tier of tiers) {
    if (selected.length >= limit) {
      break;
    }
    selected.push(...selectRoundRobin(tier, limit - selected.length, providerOrder));
  }
  return selected;
}

function assignSourceIds(sources: readonly Source[]): readonly Source[] {
  return sources.map((source, index) => ({
    ...source,
    id: `news-${source.assetClass ?? "market"}-${index + 1}`,
  }));
}

interface ProviderNewsResult {
  readonly provider: string;
  readonly result: NewsCollectionResult;
  readonly modelInputSanitized?: boolean;
}

function countNewsByProvider(
  results: readonly ProviderNewsResult[],
): Readonly<Record<string, number>> {
  const counts: Record<string, number> = {};

  for (const { provider, result } of results) {
    counts[provider] ??= 0;
    for (const source of result.newsSources) {
      const sourceProvider = source.provider ?? provider;
      counts[sourceProvider] = (counts[sourceProvider] ?? 0) + 1;
    }
  }

  return counts;
}

async function collectProviderNews(
  adapters: readonly NewsAdapter[],
  ctx: CollectContext,
): Promise<readonly ProviderNewsResult[]> {
  const results = await Promise.all(
    adapters.map(async (adapter): Promise<readonly ProviderNewsResult[]> => {
      const [generic, thematic] = await Promise.all([
        adapter.collect(ctx),
        ctx.thematicNewsQuery !== undefined && adapter.searchThematic !== undefined
          ? adapter
              .searchThematic(ctx, ctx.thematicNewsQuery)
              .catch((error: unknown): NewsCollectionResult => ({
                rawSnapshots: [],
                newsSources: [],
                sourceGaps: [
                  sourceGap({
                    source: `${adapter.provider}-thematic-news`,
                    provider: adapter.provider,
                    capability: "news",
                    cause: "fetch-failed",
                    evidenceQualityImpact: "no-cap",
                    message: error instanceof Error ? error.message : "Thematic news search failed",
                  }),
                ],
              }))
          : undefined,
      ]);
      return [
        { provider: adapter.provider, result: generic },
        ...(thematic === undefined ? [] : [{ provider: adapter.provider, result: thematic }]),
      ];
    }),
  );
  return results.flat();
}

function thematicWebSubject(ctx: CollectContext): WebGatherSubject | undefined {
  const query = ctx.thematicNewsQuery;
  return query === undefined
    ? undefined
    : {
        subjectKind: "theme",
        subjectId: query.subjectId,
        subjectLabel: query.subjectLabel,
        assetClass: ctx.command.assetClass,
      };
}

function thematicWebGap(gap: SourceGap): SourceGap {
  return sourceGap({
    source: `thematic-news-${gap.provider ?? "web-search"}`,
    message: `Thematic news web search: ${gap.message}`,
    ...(gap.provider !== undefined ? { provider: gap.provider } : {}),
    capability: "news",
    ...(gap.cause !== undefined ? { cause: gap.cause } : {}),
    evidenceQualityImpact: "no-cap",
  });
}

async function collectThematicWebNews(
  ctx: CollectContext,
): Promise<ProviderNewsResult | undefined> {
  const subject = thematicWebSubject(ctx);
  if (subject === undefined || ctx.exaApiKey === undefined || ctx.thematicNewsQuery === undefined) {
    return undefined;
  }
  const output = await executeWebGatherTool(
    "web_search",
    {
      query: `${ctx.thematicNewsQuery.terms.map((term) => `"${term}"`).join(" OR ")} latest news`,
      searchType: "news",
      numResults: ctx.newsLimit,
    },
    ctx,
    { admitSurfaced: () => {}, isAdmissible: () => false },
    subject,
  );
  return {
    provider: output.sources[0]?.provider ?? "thematic-web-search",
    modelInputSanitized: true,
    result: {
      rawSnapshots: output.rawSnapshots,
      newsSources: output.sources.map((source) => ({
        ...source,
        kind: "news",
        assetClass: ctx.command.assetClass,
      })),
      sourceGaps: output.gaps.map(thematicWebGap),
      ...(output.modelInputSanitization !== undefined
        ? { modelInputSanitization: output.modelInputSanitization }
        : {}),
    },
  };
}

export function createMultiNewsAdapter(
  adapters: readonly NewsAdapter[],
  providerOrder: readonly string[] = adapters.map((adapter) => adapter.provider),
): NewsAdapter {
  async function collectNews(ctx: CollectContext): Promise<NewsCollectionResult> {
    const initialResults = await collectProviderNews(adapters, ctx);
    const sanitizeResults = (results: readonly ProviderNewsResult[]) =>
      results.map(({ provider, result, modelInputSanitized }) => {
        if (modelInputSanitized === true) {
          return { ...result, entries: [] };
        }
        const sanitized = result.newsSources.map((source) => sanitizeNewsSource(source, provider));
        const droppedItemCount = sanitized.filter((item) => item.source === undefined).length;
        return {
          ...result,
          newsSources: sanitized.flatMap((item) => item.source ?? []),
          sourceGaps:
            droppedItemCount === 0
              ? result.sourceGaps
              : [
                  ...result.sourceGaps,
                  sourceGap({
                    source: `${provider}-news`,
                    provider,
                    capability: "news",
                    cause: "validation-failed",
                    evidenceQualityImpact: "no-cap",
                    message: `Dropped ${String(droppedItemCount)} news item(s) after model-input validation`,
                  }),
                ],
          entries: sanitized.flatMap((item) => item.entries),
        };
      });
    const initialSanitizedResults = sanitizeResults(initialResults);
    const initialDedupedSources = dedupeByCanonicalUrlOrTitle(
      initialSanitizedResults.flatMap((result) => result.newsSources),
    );
    const targets = relevanceTargets(ctx);
    const thematicWebResult =
      relevantNewsCount(initialDedupedSources, targets) === 0
        ? await collectThematicWebNews(ctx)
        : undefined;
    const results =
      thematicWebResult === undefined ? initialResults : [...initialResults, thematicWebResult];
    const sanitizedResults =
      thematicWebResult === undefined ? initialSanitizedResults : sanitizeResults(results);
    const fetchedNewsSourceCount = results.reduce(
      (total, { result }) => total + result.newsSources.length,
      0,
    );
    const dedupedSources = dedupeByCanonicalUrlOrTitle(
      sanitizedResults.flatMap((result) => result.newsSources),
    );
    const relevantBeforeSeenFilterCount = relevantNewsCount(dedupedSources, targets);
    const filtered =
      ctx.newsSeenPath !== undefined && ctx.newsSeenRetentionDays !== undefined
        ? await filterSeenNewsSources(dedupedSources, {
            path: ctx.newsSeenPath,
            retentionDays: ctx.newsSeenRetentionDays,
            command: ctx.command,
            now: new Date(ctx.fetchedAt),
            graceMs: NEWS_SEEN_GRACE_MS,
          })
        : { newsSources: dedupedSources, sourceGaps: [], graceExemptedNewsSourceCount: 0 };
    const relevantAfterSeenFilterCount = relevantNewsCount(filtered.newsSources, targets);
    const relevantKeep = keepRelevantSeenSources({
      command: ctx.command,
      dedupedSources,
      survivors: filtered.newsSources,
      targets,
      newsLimit: ctx.newsLimit,
    });
    const repeatFallbackGaps = relevantKeep.gap === undefined ? [] : [relevantKeep.gap];
    const newsSources = assignSourceIds(
      selectRelevantFirst(relevantKeep.pool, ctx.newsLimit, providerOrder, targets, ctx.command),
    );
    const relevantSelectedCount = relevantNewsCount(newsSources, targets);
    const repeatFallbackUsed = filtered.sourceGaps.some((gap) => isRepeatFallbackGap(gap));
    const persistentSuppressedNewsSourceCount = dedupedSources.length - filtered.newsSources.length;

    return {
      rawSnapshots: sanitizedResults.flatMap((result) => result.rawSnapshots),
      newsSources,
      sourceGaps: [
        ...sanitizedResults.flatMap((result) => result.sourceGaps),
        ...filtered.sourceGaps,
        ...repeatFallbackGaps,
      ],
      newsAnalytics: {
        fetchedNewsSourcesByProvider: countNewsByProvider(results),
        fetchedNewsSourceCount,
        canonicalDedupedNewsSourceCount: dedupedSources.length,
        canonicalDuplicateNewsSourceCount: fetchedNewsSourceCount - dedupedSources.length,
        persistentSuppressedNewsSourceCount,
        graceExemptedNewsSourceCount: filtered.graceExemptedNewsSourceCount,
        relevantBeforeSeenFilterCount,
        relevantSuppressedBySeenFilterCount: Math.max(
          0,
          relevantBeforeSeenFilterCount - relevantAfterSeenFilterCount,
        ),
        relevantSelectedCount,
        ...(isInstrumentCommand(ctx.command)
          ? { floorEligibleSelectedCount: floorEligibleNewsCount(newsSources, targets) }
          : {}),
        repeatFallbackKeptCount: repeatFallbackUsed ? filtered.newsSources.length : 0,
        relevantRepeatKeptCount: relevantKeep.keptRelevantRepeat.length,
        selectedNewsSourceCount: newsSources.length,
        ...selectedRelevanceAnalytics(ctx.command, newsSources, targets),
        repeatFallbackUsed,
      },
      modelInputSanitization: mergeModelInputSanitization(
        ...sanitizedResults.map((result) => result.modelInputSanitization),
        aggregateModelInputSanitization(sanitizedResults.flatMap((result) => result.entries)),
      ),
    };
  }

  return {
    name: "multi-news",
    provider: "multi-news",
    normalizeNews: yahooNewsAdapter.normalizeNews,
    collect: collectNews,
  };
}
