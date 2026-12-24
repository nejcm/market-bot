<script lang="ts">
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import type {
    ConsoleJob,
    InstrumentTimelineDetail,
    InstrumentTimelineForecast,
    WatchlistSummary,
  } from "../../types";
  import type { RunSummary } from "../../../src/run-artifact-index-types";
  import { deepEquityJobForSymbol, formatClose, formatDate, formatDateMinute } from "../view-model";
  import InstrumentRunHistory from "./instrument-run-history.svelte";
  import SymbolSearch from "./symbol-search.svelte";
  import RunNote from "./run-note.svelte";
  import WatchlistMembership from "./watchlist-membership.svelte";

  interface Props {
    readonly detail: InstrumentTimelineDetail | null;
    readonly loading: boolean;
    readonly runs: readonly RunSummary[];
    readonly pinnedRunIds: ReadonlySet<string>;
    readonly jobs: readonly ConsoleJob[];
    readonly watchlists: readonly WatchlistSummary[];
    readonly watchlistLoadError: string;
    readonly onWatchlistChanged: (id: number) => void;
    readonly onOpenWatchlists: () => void;
    readonly onOpenRun: (runId: string) => void;
    readonly onGoHome: () => void;
    readonly onQueueDeepEquity: (symbol: string) => void;
    readonly onRefreshProfile: (symbol: string) => void;
    readonly onOpenInstrument: (assetClass: string, symbol: string) => void;
  }

  let {
    detail,
    loading,
    runs,
    pinnedRunIds,
    jobs,
    onOpenRun,
    onGoHome,
    watchlists,
    watchlistLoadError,
    onWatchlistChanged,
    onOpenWatchlists,
    onQueueDeepEquity,
    onRefreshProfile,
    onOpenInstrument,
  }: Props = $props();

  let WIDTH = $state(760);
  const HEIGHT = 220;
  const PADDING_LEFT = 58;
  const PADDING_RIGHT = 18;
  const PADDING_TOP = 18;
  const PADDING_BOTTOM = 30;
  const plotWidth = $derived(WIDTH - PADDING_LEFT - PADDING_RIGHT);
  const plotHeight = HEIGHT - PADDING_TOP - PADDING_BOTTOM;
  const baselineY = HEIGHT - PADDING_BOTTOM;

  const marketCapFormat = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  });

  function formatMarketCap(value: number, currency: string | undefined): string {
    if (currency === undefined) {
      return marketCapFormat.format(value);
    }
    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(value);
    } catch {
      // Unknown currency codes render as a bare number.
      return new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(value);
    }
  }

  const runningJob = $derived(
    detail !== null && detail.assetClass === "equity"
      ? deepEquityJobForSymbol(jobs, detail.symbol)
      : undefined,
  );

  function confirmRunDeepEquity(): void {
    if (detail === null) {
      return;
    }
    if (
      globalThis.confirm(
        `Queue a deep equity run for ${detail.symbol}? A deep run takes about 12 minutes and uses roughly 438k live model tokens.`,
      )
    ) {
      onQueueDeepEquity(detail.symbol);
    }
  }

  function dateTickStep(length: number): number {
    return Math.max(1, Math.ceil(length / Math.max(2, Math.floor(plotWidth / 72))));
  }

  const points = $derived.by(() => {
    const prices = detail?.pricePoints ?? [];
    if (prices.length === 0) {
      return [];
    }
    const closes = prices.map((point) => point.close);
    const min = Math.min(...closes);
    const max = Math.max(...closes);
    const range = max - min || 1;
    return prices.map((point, index) => ({
      ...point,
      x: PADDING_LEFT + (index / Math.max(1, prices.length - 1)) * plotWidth,
      y: PADDING_TOP + ((max - point.close) / range) * plotHeight,
    }));
  });
  const pathData = $derived(
    points
      .map(
        (point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
      )
      .join(" "),
  );
  const minClose = $derived(
    points.length === 0 ? 0 : Math.min(...points.map((point) => point.close)),
  );
  const maxClose = $derived(
    points.length === 0 ? 0 : Math.max(...points.map((point) => point.close)),
  );
  const dateTicks = $derived(
    points.filter((_, index) => (points.length - 1 - index) % dateTickStep(points.length) === 0),
  );

  const OUTCOME_CLASS: Record<string, string> = {
    "event-true": "border-[#9fc2c8] bg-[#e7f1f3] text-[#166e7d]",
    "event-false": "border-border bg-secondary text-[#5c6066]",
    pending: "border-[#c9c4ba] bg-transparent text-[#8a8f96]",
    voided: "border-[#d9c89a] bg-[#fbf6ea] text-[#8a6116]",
    abandoned: "border-[#d9c89a] bg-[#fbf6ea] text-[#8a6116]",
    unscored: "border-[#d9c89a] bg-[#fbf6ea] text-[#8a6116]",
    malformed: "border-[#d9c89a] bg-[#fbf6ea] text-[#8a6116]",
  };
  const OUTCOME_LABEL: Record<string, string> = {
    "event-true": "event true",
    "event-false": "event false",
    pending: "pending",
    voided: "voided",
    abandoned: "abandoned",
    unscored: "unscored",
    malformed: "malformed score",
  };

  function pct(value: number): string {
    return `${String(Math.round(value * 100))}%`;
  }

  function rowOutcome(forecast: InstrumentTimelineForecast): string {
    return OUTCOME_LABEL[forecast.outcome] ?? forecast.outcome;
  }
</script>

{#if loading}
  <div class="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
    Loading instrument timeline...
  </div>
{:else if detail === null}
  <div
    class="rounded-lg border border-dashed border-input p-9 text-center text-sm text-muted-foreground"
  >
    Select an instrument to inspect its timeline.
  </div>
{:else if detail.notFound === true}
  <div data-screen-label="Unknown instrument">
    <div class="font-mono text-[11px] text-muted-foreground">
      <button
        class="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        type="button"
        onclick={onGoHome}
      >
        instruments
      </button>
      / {detail.assetClass}:{detail.symbol}
    </div>

    <div
      class="mt-4 rounded-lg border border-dashed border-input p-9 text-center text-sm text-muted-foreground"
    >
      {detail.symbol} is not an SEC-registered equity ticker, so it cannot be researched here.
      Search covers SEC registrants, including foreign filers.
    </div>

    <div class="mx-auto mt-4 max-w-md">
      <SymbolSearch {onOpenInstrument} />
    </div>
  </div>
{:else}
  <div data-screen-label="Instrument timeline">
    <div class="font-mono text-[11px] text-muted-foreground">
      <button
        class="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        type="button"
        onclick={onGoHome}
      >
        instruments
      </button>
      / {detail.assetClass}:{detail.symbol}
    </div>

    <div class="mt-2.5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div class="flex flex-wrap items-center gap-2.5">
          <h1 class="text-[21px] font-semibold tracking-tight">{detail.symbol}</h1>
          {#if detail.assetClass === "equity"}
            {#key detail.instrumentKey}
              <RunNote kind="instrument" noteKey={detail.instrumentKey} />
            {/key}
            <WatchlistMembership
              symbol={detail.symbol}
              {watchlists}
              {watchlistLoadError}
              onChanged={onWatchlistChanged}
              {onOpenWatchlists}
            />
            {#if runningJob !== undefined}
              <span
                class="flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border border-[#cfe0e3] bg-accent px-2.5 font-mono text-[10.5px] text-primary"
              >
                deep equity {runningJob.status}
              </span>
            {:else}
              <button
                class="flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border border-[#cfe0e3] bg-accent px-2.5 font-mono text-[10.5px] text-primary transition hover:border-[#9fc2c8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                type="button"
                onclick={confirmRunDeepEquity}
              >
                Run deep equity
              </button>
            {/if}
          {/if}
        </div>
        <div class="mt-1 font-mono text-xs text-[#5c6066]">
          {detail.assetClass}
          {#if detail.profile?.status === "available"}
            · {detail.profile.profile.name}
          {/if}
        </div>
      </div>
      <div class="grid grid-cols-2 gap-4 text-right sm:grid-cols-4">
        <div>
          <div class="font-mono text-[17px] font-medium">{detail.counts.total}</div>
          <div class="mt-0.5 text-[10.5px] uppercase tracking-wider text-muted-foreground">
            Forecasts
          </div>
        </div>
        <div>
          <div class="font-mono text-[17px] font-medium">{detail.counts.eventTrue}</div>
          <div class="mt-0.5 text-[10.5px] uppercase tracking-wider text-muted-foreground">
            Event true
          </div>
        </div>
        <div>
          <div class="font-mono text-[17px] font-medium">{detail.counts.eventFalse}</div>
          <div class="mt-0.5 text-[10.5px] uppercase tracking-wider text-muted-foreground">
            Event false
          </div>
        </div>
        <div>
          <div class="font-mono text-[17px] font-medium">
            {detail.counts.pending + detail.counts.unscored}
          </div>
          <div class="mt-0.5 text-[10.5px] uppercase tracking-wider text-muted-foreground">
            Open
          </div>
        </div>
      </div>
    </div>

    {#if detail.assetClass === "equity" && detail.profile !== undefined}
      <section
        class="mt-5 rounded-lg border border-border bg-card px-4.5 py-4"
        data-screen-label="Instrument profile"
      >
        {#if detail.profile.status === "gap"}
          <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <div class="flex items-start gap-3">
              <span
                class="mt-px shrink-0 rounded border border-[#d9c89a] bg-[#f5ecd6] px-1.5 py-px font-mono text-[10px] text-[#8a6116]"
              >
                SOURCE GAP
              </span>
              <span class="text-[12.5px] leading-normal text-[#4a4334]">
                {detail.profile.message}
              </span>
            </div>
            <button
              class="flex h-6 items-center gap-1.5 rounded-md border border-[#cfe0e3] bg-accent px-2 font-mono text-[10px] text-primary transition hover:border-[#9fc2c8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              type="button"
              aria-label="Refresh profile for {detail.symbol}"
              onclick={() => onRefreshProfile(detail.symbol)}
            >
              <RefreshCw class="size-3" />
              refresh
            </button>
          </div>
        {:else}
          {@const profile = detail.profile.profile}
          <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 class="text-sm font-semibold">{profile.name}</h2>
            <button
              class="flex h-6 items-center gap-1.5 rounded-md border border-[#cfe0e3] bg-accent px-2 font-mono text-[10px] text-primary transition hover:border-[#9fc2c8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              type="button"
              aria-label="Refresh profile for {detail.symbol}"
              onclick={() => onRefreshProfile(detail.symbol)}
            >
              <RefreshCw class="size-3" />
              refresh
            </button>
          </div>
          <div class="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3">
            <div>
              <div class="text-[10.5px] uppercase tracking-wider text-muted-foreground">Ticker</div>
              <div class="font-mono text-xs text-[#1f2225]">{profile.ticker}</div>
            </div>
            {#if profile.exchange !== undefined}
              <div>
                <div class="text-[10.5px] uppercase tracking-wider text-muted-foreground">
                  Exchange
                </div>
                <div class="font-mono text-xs text-[#1f2225]">{profile.exchange}</div>
              </div>
            {/if}
            {#if profile.industry !== undefined}
              <div>
                <div class="text-[10.5px] uppercase tracking-wider text-muted-foreground">
                  Industry
                </div>
                <div class="text-xs text-[#1f2225]">{profile.industry}</div>
              </div>
            {/if}
            {#if profile.marketCap !== undefined}
              <div>
                <div class="text-[10.5px] uppercase tracking-wider text-muted-foreground">
                  Market cap
                </div>
                <div class="font-mono text-xs text-[#1f2225]">
                  {formatMarketCap(profile.marketCap, profile.currency)}
                </div>
              </div>
            {/if}
            {#if profile.country !== undefined}
              <div>
                <div class="text-[10.5px] uppercase tracking-wider text-muted-foreground">
                  Country
                </div>
                <div class="text-xs text-[#1f2225]">{profile.country}</div>
              </div>
            {/if}
            {#if profile.ipo !== undefined}
              <div>
                <div class="text-[10.5px] uppercase tracking-wider text-muted-foreground">IPO</div>
                <div class="font-mono text-xs text-[#1f2225]">{profile.ipo}</div>
              </div>
            {/if}
          </div>
          <div class="mt-2.5 font-mono text-[10.5px] text-muted-foreground">
            provider profile as of {formatDate(profile.fetchedAt)}
          </div>
        {/if}
      </section>
    {/if}

    {#if detail.warnings.malformedRunCount > 0 || detail.warnings.malformedPredictionCount > 0}
      <div
        class="mt-4 rounded-lg border border-[#d9c89a] bg-[#fbf6ea] px-4 py-3 text-xs text-[#4a4334]"
      >
        Skipped malformed artifacts: {detail.warnings.malformedRunCount} run(s),
        {detail.warnings.malformedPredictionCount} forecast expression(s).
      </div>
    {/if}

    <section class="mt-5 rounded-lg border border-border bg-card px-4.5 py-4">
      <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h2 class="text-sm font-semibold">Verified closes</h2>
        <span class="font-mono text-[10.5px] text-muted-foreground">{detail.source} timeline</span>
      </div>
      {#if points.length === 0}
        <div
          class="mt-3 rounded-md border border-dashed border-input p-6 text-sm text-muted-foreground"
        >
          No verified close series is available for this instrument.
        </div>
      {:else}
        <div class="mt-3" bind:clientWidth={WIDTH}>
          <svg
            class="block h-[220px] w-full"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img"
            aria-label="Verified close history for {detail.symbol}"
          >
            <line
              x1={PADDING_LEFT}
              x2={WIDTH - PADDING_RIGHT}
              y1={baselineY}
              y2={baselineY}
              stroke="currentColor"
              class="text-border"
            />
            <text
              x={PADDING_LEFT - 8}
              y={PADDING_TOP + 4}
              text-anchor="end"
              class="fill-muted-foreground font-mono text-[10px]"
            >
              {formatClose(maxClose)}
            </text>
            <text
              x={PADDING_LEFT - 8}
              y={baselineY + 4}
              text-anchor="end"
              class="fill-muted-foreground font-mono text-[10px]"
            >
              {formatClose(minClose)}
            </text>
            <path d={pathData} fill="none" stroke="#4ba3b2" stroke-width="2.5" />
            {#each dateTicks as tick}
              <text
                x={tick.x}
                y={HEIGHT - 10}
                text-anchor="middle"
                class="fill-muted-foreground font-mono text-[9.5px]"
              >
                {tick.date.slice(5)}
              </text>
            {/each}
          </svg>
        </div>
      {/if}
    </section>

    <InstrumentRunHistory
      {runs}
      {pinnedRunIds}
      assetClass={detail.assetClass}
      symbol={detail.symbol}
      {onOpenRun}
    />

    <section class="mt-5 rounded-lg border border-border bg-card px-4.5 py-4">
      <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h2 class="text-sm font-semibold">Forecasts</h2>
        <span class="font-mono text-[10.5px] text-muted-foreground">
          {formatDate(detail.generatedAt)}
        </span>
      </div>
      {#if detail.entries.length === 0}
        <div class="mt-3 py-4 text-sm text-muted-foreground">
          No forecasts found for this instrument.
        </div>
      {:else}
        <div class="mt-3 divide-y divide-[#f0ede7]">
          {#each detail.entries as forecast}
            <div
              class="grid items-baseline gap-3 py-3 lg:grid-cols-[120px_minmax(0,1fr)_92px_96px_112px]"
            >
              <button
                class="text-left font-mono text-[11px] text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                type="button"
                onclick={() => onOpenRun(forecast.runId)}
              >
                {formatDateMinute(forecast.generatedAt)}
              </button>
              <div>
                <div class="font-serif text-sm leading-[1.5] text-[#1f2225]">{forecast.claim}</div>
                <div class="mt-1 flex flex-wrap gap-1.5 font-mono text-[10px] text-[#8a8f96]">
                  <span>{forecast.jobType}</span>
                  <span>{forecast.scope}</span>
                  <span>{forecast.subject}</span>
                  {#if forecast.origin === "grid"}
                    <span title="Event Grid: fixed event issued by code, priced by the model">
                      grid
                    </span>
                  {/if}
                  {#if forecast.missAutopsyCause !== undefined}
                    <span>cause {forecast.missAutopsyCause}</span>
                  {/if}
                </div>
              </div>
              <div class="font-mono text-xs font-medium">
                {pct(forecast.probability)}
                {#if forecast.baselineProbability !== undefined}
                  <div
                    class="text-[10px] font-normal text-[#5c6066]"
                    title="Forecast Baseline: frozen no-skill reference"
                  >
                    base {pct(forecast.baselineProbability)}
                  </div>
                {/if}
              </div>
              <div class="font-mono text-[11.5px] text-[#5c6066]">
                {forecast.horizonTradingDays} td
              </div>
              <div>
                <span
                  class="rounded border px-1.75 py-0.5 font-mono text-[10px] {OUTCOME_CLASS[
                    forecast.outcome
                  ]}"
                >
                  {rowOutcome(forecast)}
                </span>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </section>
  </div>
{/if}
