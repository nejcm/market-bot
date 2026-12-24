<script lang="ts">
  // Deep import: the package barrel pulls every icon into the SSR graph.
  import Menu from "@lucide/svelte/icons/menu";
  import Pin from "@lucide/svelte/icons/pin";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import type { RunDetail, WatchlistSummary } from "../../types";
  import type { RunSummary } from "../../../src/run-artifact-index-types";
  import type { ReportDetail } from "../app-settings";
  import { formatDate, jsonBlock, runLabel } from "../view-model";
  import { buildRunWorkspaceView, type RunWorkspaceSectionKey } from "../run-workspace-view";
  import { DATA_SEGMENTS, TABS, type DataSegment, type Tab } from "./console-types";
  import RunChat from "./run-chat.svelte";
  import RunNote from "./run-note.svelte";
  import WatchlistMembership from "./watchlist-membership.svelte";
  import ObservableForecasts from "./observable-forecasts.svelte";
  import WebSubjectProfile from "./web-subject-profile.svelte";
  import BusinessFramework from "./business-framework.svelte";
  import MetricSections from "./metric-sections.svelte";
  import CaseCards from "./case-cards.svelte";
  import CoverageGapsAdvanced from "./coverage-gaps-advanced.svelte";
  import CoverageGapsSimple from "./coverage-gaps-simple.svelte";
  import EquityLedger from "./equity-ledger.svelte";
  import EquityLedgerHeader from "./equity-ledger-header.svelte";
  import EquityCompleteness from "./equity-completeness.svelte";
  import EquityMetrics from "./equity-metrics.svelte";
  import FinancialLensStats from "./financial-lens-stats.svelte";
  import FundamentalHistory from "./fundamental-history.svelte";
  import BalanceSheetHistory from "./balance-sheet-history.svelte";
  import CapitalReturnHistory from "./capital-return-history.svelte";
  import ValuationWorkbench from "./valuation-workbench.svelte";
  import ReverseDcf from "./reverse-dcf.svelte";
  import PeerImpliedRange from "./peer-implied-range.svelte";
  import MarketSnapshot from "./market-snapshot.svelte";
  import AnalystEstimateDistributions from "./analyst-estimate-distributions.svelte";
  import ExtendedEvidence from "./extended-evidence.svelte";
  import InstrumentRunHistory from "./instrument-run-history.svelte";
  import RunFailureSummary from "./run-failure-summary.svelte";
  import RunSourcesTable from "./run-sources-table.svelte";
  import RunFileBrowser from "./run-file-browser.svelte";

  interface Props {
    readonly activeTab: Tab;
    readonly reportDetail?: ReportDetail;
    readonly showSources?: boolean;
    readonly detail: RunDetail | null;
    readonly loadingDetail: boolean;
    readonly runs: readonly RunSummary[];
    readonly selectedFile: string;
    readonly fileContent: string;
    readonly highlightSourceId: string;
    readonly pinned: boolean;
    readonly pinnedRunIds: ReadonlySet<string>;
    readonly onTabChange: (tab: Tab) => void;
    readonly onReportDetailChange?: (value: ReportDetail) => void;
    readonly onShowSourcesChange?: (value: boolean) => void;
    readonly onLoadFile: (path: string) => void;
    readonly onGoHome: () => void;
    readonly onOpenRun: (runId: string) => void;
    readonly onHighlightSource: (sourceId: string) => void;
    readonly onOpenInstrument: (assetClass: string, symbol: string) => void;
    readonly pinToggleDisabled: boolean;
    readonly onTogglePin: () => void;
    readonly watchlists: readonly WatchlistSummary[];
    readonly watchlistLoadError: string;
    readonly onWatchlistChanged: (id: number) => void;
    readonly onOpenWatchlists: () => void;
    readonly onOpenMenu?: () => void;
  }

  let {
    activeTab,
    reportDetail = "simple",
    showSources = false,
    detail,
    loadingDetail,
    runs,
    selectedFile,
    fileContent,
    highlightSourceId,
    pinned,
    pinnedRunIds,
    onTabChange,
    onReportDetailChange = () => {},
    onShowSourcesChange = () => {},
    onLoadFile,
    onGoHome,
    onOpenRun,
    onHighlightSource,
    onOpenInstrument,
    pinToggleDisabled,
    onTogglePin,
    watchlists,
    watchlistLoadError,
    onWatchlistChanged,
    onOpenWatchlists,
    onOpenMenu = () => {},
  }: Props = $props();

  interface CitePopover {
    readonly id: string;
    readonly title: string;
    readonly kind: string;
    readonly provider: string;
    readonly x: number;
    readonly y: number;
  }

  const POPOVER_WIDTH = 290;
  const POPOVER_MARGIN = 150;

  let dataSegment = $state<DataSegment>("analytics");
  let cite = $state<CitePopover | null>(null);
  const sectionEls: Partial<Record<RunWorkspaceSectionKey, HTMLElement>> = {};

  const workspace = $derived(detail === null ? undefined : buildRunWorkspaceView(detail));
  const failed = $derived(workspace?.failure !== undefined);
  const failure = $derived(workspace?.failure?.diagnostics);
  const equityPresentation = $derived(workspace?.equityPresentation);
  /* Equity runs carry the ledger verdict bar on every tab, so the shared run
     header would repeat the same name, price and counts directly above it. */
  const showRunHeader = $derived(equityPresentation === undefined && !failed);
  const hasInstrument = $derived(
    (detail?.summary.assetClass ?? "").trim() !== "" &&
      (detail?.summary.symbol ?? "").trim() !== "",
  );
  const watchlistSymbol = $derived(
    !failed && detail?.summary.jobType === "equity"
      ? (detail.summary.symbol ?? "").trim().toUpperCase()
      : "",
  );
  const visibleTabs = $derived(TABS.filter((tab) => tab !== "runs" || hasInstrument));
  const reportSummary = $derived(
    equityPresentation?.defaultView.researchSummary ?? workspace?.report.summary ?? "",
  );
  const reportMarkdown = $derived(workspace?.report.markdown);
  const findingItems = $derived(workspace?.report.findings ?? []);
  const scenarioItems = $derived(workspace?.report.scenarios ?? []);
  const forecastItems = $derived(workspace?.forecasts.items ?? []);
  const groupedForecastItems = $derived(workspace?.forecasts.groups ?? []);
  const forecastStats = $derived(
    workspace?.forecasts.stats ?? {
      total: 0,
      resolved: 0,
      hits: 0,
      misses: 0,
      voided: 0,
      abandoned: 0,
      malformed: 0,
      pending: 0,
    },
  );
  const forecastHorizons = $derived(workspace?.forecasts.horizons ?? []);
  const sourceItems = $derived(workspace?.sources.items ?? []);
  const splitGaps = $derived(workspace?.gaps ?? { shortfalls: [], otherGaps: [], triagedGaps: [] });
  const extendedEvidence = $derived(workspace?.evidence.extendedItems ?? []);
  const businessFramework = $derived(workspace?.evidence.businessFramework);
  const metricSections = $derived(workspace?.evidence.metricSections);
  const webSubjectProfile = $derived(workspace?.evidence.webSubjectProfile);
  const financialLensGroups = $derived(workspace?.report.financialLensGroups ?? []);
  const fundamentalHistory = $derived(workspace?.fundamentalHistory);
  const valuationWorkbench = $derived(workspace?.valuationWorkbench);
  const reverseDcf = $derived(workspace?.reverseDcf);
  const appendixCompleteness = $derived(equityPresentation?.advanced.completeness);
  const peerImpliedRange = $derived(workspace?.peerImpliedRange);
  const targetHealth = $derived(workspace?.forecasts.targetHealth);
  const historicalAudit = $derived(workspace?.evidence.historicalContext);
  const showForecastsSection = $derived(workspace?.forecasts.visible ?? false);
  const showGapsSection = $derived(workspace?.gaps.visible ?? false);
  const snapshot = $derived(workspace?.snapshot?.value);
  const snapshotTradingViewUrl = $derived(workspace?.snapshot?.tradingViewUrl);

  const caseSections = $derived(workspace?.report.cases ?? []);
  const readerCaseSections = $derived(equityPresentation?.defaultView.cases ?? []);

  const tocEntries = $derived(
    (workspace?.tableOfContents ?? []).filter(
      (entry) => reportDetail === "advanced" || !entry.advancedOnly,
    ),
  );

  /* The ledger nav is one horizontal strip, so it carries the sections a reader
     jumps between, in report order: the thesis, its measurable claims, the
     valuation reasoning, then diagnostics. The long tail — reverse DCF, lens
     stats, the history tables, the evidence appendix — stays reachable by
     scrolling the report. */
  const LEDGER_NAV_KEYS: ReadonlySet<RunWorkspaceSectionKey> = new Set<RunWorkspaceSectionKey>([
    "equityOverview",
    "researchSummary",
    "summary",
    "financialTrends",
    "financialPosition",
    "findings",
    "cases",
    "snapshot",
    "forecasts",
    "scenarios",
    "valuationWorkbench",
    "peerImpliedRange",
    "earningsConsensus",
    "equityMetrics",
    "gaps",
  ]);
  const ledgerNavEntries = $derived(
    tocEntries.filter((entry) => LEDGER_NAV_KEYS.has(entry.key)).slice(0, 15),
  );

  /* The control only governs the Report tab, so it stays out of the tab row on
     the others; the wrapper collapses with it to leave their layout untouched. */
  const showReportDetailToggle = $derived(
    equityPresentation !== undefined && activeTab === "report",
  );

  const TAB_LABELS: Record<Tab, string> = {
    report: "Report",
    runs: "Runs",
    sources: "Sources",
    data: "Data",
    files: "Files",
    chat: "Chat",
  };
  const SEGMENT_LABELS: Record<DataSegment, string> = {
    analytics: "Analytics",
    trace: "Trace",
    score: "Score",
    missAutopsy: "Miss autopsy",
  };

  const dataContent = $derived.by(() => {
    if (detail === null) {
      return "Not available";
    }

    return jsonBlock(detail[dataSegment]);
  });

  /* Every section already registers itself for the nav, so the same hook names
     it in the DOM: `[data-section="valuationWorkbench"]` finds it in devtools,
     screenshots and browser automation. */
  function bindSection(key: RunWorkspaceSectionKey): (el: HTMLElement) => void {
    return (el) => {
      sectionEls[key] = el;
      el.dataset.section = key;
    };
  }

  function scrollToSection(key: RunWorkspaceSectionKey): void {
    sectionEls[key]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function showCite(event: MouseEvent, sourceId: string): void {
    const source = sourceItems.find((item) => item.id === sourceId);
    cite = {
      id: sourceId,
      title: source?.title ?? "Unknown source",
      kind: source?.kind ?? "?",
      provider: source?.provider ?? "?",
      x: Math.max(12, Math.min(event.clientX + 14, globalThis.innerWidth - POPOVER_WIDTH - 20)),
      y: Math.min(event.clientY + 18, globalThis.innerHeight - POPOVER_MARGIN),
    };
  }

  function openSource(sourceId: string): void {
    cite = null;
    onHighlightSource(sourceId);
    onTabChange("sources");
  }
</script>

{#snippet switchToggle(
  label: string,
  offLabel: string,
  onLabel: string,
  checked: boolean,
  onToggle: (next: boolean) => void,
)}
  <div class="flex items-center gap-2.5" role="group" aria-label={label}>
    <span
      class="font-mono text-[10px] uppercase tracking-[0.12em] {checked
        ? 'text-muted-foreground'
        : 'text-foreground'}"
    >
      {offLabel}
    </span>
    <button
      class="relative h-4 w-7.5 border border-input bg-secondary transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label="{onLabel} toggle"
      onclick={() => onToggle(!checked)}
    >
      <span
        class="absolute top-0.5 h-2.5 w-2.5 bg-primary transition-all {checked
          ? 'left-4'
          : 'left-0.5'}"
      ></span>
    </button>
    <span
      class="font-mono text-[10px] uppercase tracking-[0.12em] {checked
        ? 'text-foreground'
        : 'text-muted-foreground'}"
    >
      {onLabel}
    </span>
  </div>
{/snippet}

{#snippet citeChips(sourceIds: readonly string[])}
  {#if showSources}
    {#each sourceIds as sourceId}
      <button
        class="mr-0.75 inline-block rounded border border-[#cfe0e3] bg-accent px-1.5 align-[2px] font-mono text-[10px] text-primary transition hover:border-[#9fc2c8] hover:bg-[#dcebee] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        type="button"
        onmouseenter={(event) => showCite(event, sourceId)}
        onmouseleave={() => (cite = null)}
        onclick={() => openSource(sourceId)}
      >
        {sourceId}
      </button>
    {/each}
  {/if}
{/snippet}

{#snippet sectionHeading(label: string)}
  <div
    class="border-b border-border pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] text-muted-foreground"
  >
    {label}
  </div>
{/snippet}

{#if loadingDetail}
  <div class="space-y-4" data-screen-label="Run loading">
    <Skeleton class="h-8 w-72" />
    <Skeleton class="h-5 w-96" />
    <Skeleton class="h-40 w-full max-w-180" />
    <Skeleton class="h-64 w-full max-w-180" />
  </div>
{:else if detail === null}
  <div
    class="rounded-lg border border-dashed border-input p-9 text-center text-sm text-muted-foreground"
  >
    Select a run to inspect the research artifact.
  </div>
{:else}
  <div data-screen-label="Run workspace">
    <!-- One sticky chrome row: the run path on the left, the tabs on the right.
         Its fixed height is what the ledger's section nav sticks beneath. -->
    <div
      class="sticky top-0 z-30 flex h-11 items-center justify-between gap-4 bg-background -mx-4 px-4 md:px-0 md:mx-0"
      data-section="navigation"
    >
      <div class="flex min-w-0 items-center gap-2">
        <!-- Below the sidebar breakpoint the run nav is the only chrome on
             screen, so it carries the sidebar trigger. -->
        <button
          class="flex size-8.75 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
          type="button"
          aria-label="Open navigation"
          onclick={onOpenMenu}
        >
          <Menu class="size-4" />
        </button>
        <div class="min-w-0 truncate font-mono text-[11px] text-muted-foreground">
          <button
            class="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            type="button"
            onclick={onGoHome}
          >
            runs
          </button>
          / {detail.summary.runId}
        </div>
        {#key detail.summary.runId}
          <RunNote kind="run" noteKey={detail.summary.runId} size="header" />
        {/key}
        {#if watchlistSymbol !== ""}
          <WatchlistMembership
            symbol={watchlistSymbol}
            {watchlists}
            {watchlistLoadError}
            onChanged={onWatchlistChanged}
            {onOpenWatchlists}
            size="header"
          />
        {/if}
        <button
          class="flex size-8.75 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          type="button"
          disabled={pinToggleDisabled}
          aria-label={pinned ? "Unpin run" : "Pin run"}
          aria-pressed={pinned}
          title={pinned ? "Unpin run" : "Pin run to the top of run lists"}
          onclick={onTogglePin}
        >
          <Pin class="size-4 {pinned ? 'fill-current text-[#c9a24b]' : ''}" />
        </button>
      </div>
      <!-- The pill row needs more width than a phone has next to the run path,
           so narrow viewports pick the tab from the platform's own menu. -->
      <select
        class="h-8.75 shrink-0 rounded-full border border-border bg-secondary pl-3.5 pr-2 text-[12.5px] font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
        aria-label="Run section"
        value={activeTab}
        onchange={(event) => onTabChange(event.currentTarget.value as Tab)}
      >
        {#each visibleTabs as tab}
          <option value={tab}>{TAB_LABELS[tab]}</option>
        {/each}
      </select>
      <div
        class="hidden h-8.75 items-center gap-0.5 overflow-x-auto rounded-full border border-border bg-secondary p-0.75 scrollbar-none sm:flex [&::-webkit-scrollbar]:hidden"
        role="tablist"
      >
        {#each visibleTabs as tab}
          <button
            class="shrink-0 rounded-full px-3.5 py-1 text-[12.5px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring {activeTab ===
            tab
              ? 'bg-foreground font-semibold text-background'
              : 'font-normal text-muted-foreground hover:text-foreground'}"
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            onclick={() => onTabChange(tab)}
          >
            {TAB_LABELS[tab]}
          </button>
        {/each}
      </div>
    </div>

    {#if activeTab === "report" && !failed}
      <div class="mt-3 flex flex-wrap items-center justify-end gap-x-7 gap-y-2">
        {#if showReportDetailToggle}
          {@render switchToggle(
            "Report detail",
            "Simple",
            "Advanced",
            reportDetail === "advanced",
            (next) => onReportDetailChange(next ? "advanced" : "simple"),
          )}
        {/if}
        {@render switchToggle(
          "Source chips",
          "Sources off",
          "Sources on",
          showSources,
          onShowSourcesChange,
        )}
      </div>
    {/if}

    <!-- Equity runs keep the ledger's verdict bar on every tab, so the sheet
         header is the one identity block for the run. -->
    {#if equityPresentation !== undefined && activeTab !== "report"}
      <div class="ledger-sheet mt-2.5 border border-border bg-card shadow-[0_1px_0_#e4e0d6]">
        <EquityLedgerHeader
          summary={detail.summary}
          displayName={workspace?.equityHeader?.displayName ?? runLabel(detail.summary)}
          presentation={equityPresentation}
          {reportDetail}
          peerSupportability={valuationWorkbench?.peerSupportability}
          showMetrics={false}
          {citeChips}
          {bindSection}
          {onOpenInstrument}
        />
      </div>
    {/if}

    {#if showRunHeader}
      <div class="mt-2.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="text-[21px] font-semibold tracking-tight">
            {runLabel(detail.summary)}
          </h1>
          <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5c6066]">
            <span>{formatDate(detail.summary.generatedAt)}</span>
            {#if detail.summary.assetClass !== undefined && detail.summary.symbol !== undefined}
              <button
                class="rounded border border-[#cfe0e3] bg-accent px-1.75 py-0.5 font-mono text-[10px] text-primary hover:border-[#9fc2c8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                type="button"
                onclick={() =>
                  onOpenInstrument(detail.summary.assetClass ?? "", detail.summary.symbol ?? "")
                }
              >
                {detail.summary.assetClass}:{detail.summary.symbol}
              </button>
            {/if}
          </div>
        </div>
        <div class="flex flex-wrap items-end justify-end gap-5.5">
          {#each
            [
              { value: detail.summary.confidence ?? "—", label: "Evidence Quality" },
              { value: String(detail.summary.sourceCount), label: "Sources" },
              { value: String(detail.summary.availableFiles.length), label: "Files" },
            ] as stat
          }
            <div class="text-right">
              <div class="font-mono text-[17px] font-medium">{stat.value}</div>
              <div class="mt-0.5 text-[10.5px] uppercase tracking-wider text-muted-foreground">
                {stat.label}
              </div>
            </div>
          {/each}
        </div>
      </div>
    {/if}

    {#if detail.reportStatus === "malformed"}
      <div
        class="mt-3 flex items-start gap-3 rounded-lg border border-[#d9c89a] bg-[#fbf6ea] px-4 py-3"
      >
        <span
          class="mt-px shrink-0 rounded border border-[#d9c89a] bg-[#f5ecd6] px-1.5 py-px font-mono text-[10px] text-[#8a6116]"
        >
          WARN
        </span>
        <span class="text-[12.5px] leading-normal text-[#4a4334]">
          report.json fails the strict report reader, so scoring and Calibration exclude this run.
          {#if detail.report !== undefined}The view below renders the raw file.{/if}
        </span>
      </div>
    {/if}

    {#if activeTab === "report" && failed}
      <RunFailureSummary {failure} />
    {:else if activeTab === "report"}
      <div
        class={
          equityPresentation === undefined
            ? "mt-6 grid gap-11 xl:grid-cols-[minmax(0,820px)_200px]"
            : "mt-6"
        }
      >
        <article class="min-w-0">
          {#if equityPresentation !== undefined}
            <EquityLedger
              summary={detail.summary}
              displayName={workspace?.equityHeader?.displayName ?? runLabel(detail.summary)}
              presentation={equityPresentation}
              {reportDetail}
              caseSections={readerCaseSections}
              {sourceItems}
              {snapshot}
              {snapshotTradingViewUrl}
              {forecastHorizons}
              peerSupportability={valuationWorkbench?.peerSupportability}
              tocEntries={ledgerNavEntries}
              {citeChips}
              {bindSection}
              onScrollToSection={scrollToSection}
              {onOpenInstrument}
            >
              {#if reportDetail === "advanced"}
                {@render reportBody()}
              {:else}
                {#if showForecastsSection}
                  <ObservableForecasts
                    {forecastItems}
                    {groupedForecastItems}
                    {forecastStats}
                    {targetHealth}
                    assetClass={detail.summary.assetClass ?? ""}
                    compact
                    {citeChips}
                    {bindSection}
                    {onOpenInstrument}
                  />
                {/if}
                {@render earningsConsensusSection()}
              {/if}
            </EquityLedger>

            <!-- Coverage gaps and the raw markdown stay outside the sheet. -->
            {#if reportDetail === "simple"}
              <div
                class="ledger-extras mt-7 border border-border bg-card px-4 sm:px-7 pb-7 pt-1 shadow-[0_1px_0_#e4e0d6]"
              >
                <CoverageGapsSimple
                  materialGaps={equityPresentation.defaultView.materialGaps}
                  financialCoreStatus={equityPresentation.defaultView.financialCoreStatus}
                  sectionKey="gaps"
                  {bindSection}
                />
              </div>
            {:else}
              <div
                class="ledger-extras mt-7 border border-border bg-card px-4 sm:px-7 pb-7 pt-6 shadow-[0_1px_0_#e4e0d6]"
              >
                {@render reportTail()}
              </div>
            {/if}
          {:else}
            {@render reportBody()}
            {@render reportTail()}
          {/if}
        </article>

        <!-- Advanced order: the thesis first, then the measurable claims, the
               valuation reasoning behind them, the fundamentals backing it, and
               the evidence and diagnostics appendix last. -->
        {#snippet earningsConsensusSection()}
          <section {@attach bindSection("earningsConsensus")} class="mt-8.5 scroll-mt-24">
            {@render sectionHeading("Upcoming earnings & consensus")}
            {#if (equityPresentation?.defaultView.earningsConsensus.items.length ?? 0) > 0}
              <div
                class="mt-3 grid border-l border-t border-[#e4e0d6] bg-secondary sm:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]"
              >
                {#each equityPresentation?.defaultView.earningsConsensus.items ?? [] as item}
                  <div class="border-b border-r border-[#e4e0d6] px-3.5 py-3">
                    <div
                      class="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
                    >
                      {item.label}
                    </div>
                    <div class="mt-1.5 font-mono text-[12.5px] text-foreground">{item.value}</div>
                    {@render citeChips(item.sourceIds)}
                  </div>
                {/each}
              </div>
            {:else if equityPresentation?.defaultView.earningsConsensus.setupCollected === false}
              <div class="mt-3 text-sm text-muted-foreground">
                Earnings setup was not collected for this run; upcoming earnings were not checked.
              </div>
            {:else}
              <div class="mt-3 text-sm text-muted-foreground">
                No confirmed upcoming earnings or consensus data is available.
              </div>
            {/if}
          </section>
        {/snippet}

        {#snippet reportBody()}
          {#if reportSummary !== "" && equityPresentation === undefined}
            <div
              {@attach bindSection("summary")}
              class="scroll-mt-5 font-serif text-[16.5px] leading-[1.65] text-[#2a2d30]"
            >
              {reportSummary}
            </div>
          {/if}

          {#if equityPresentation === undefined && findingItems.length > 0}
            <section {@attach bindSection("findings")} class="mt-8.5 scroll-mt-5">
              {@render sectionHeading("Key findings")}
              {#each findingItems as item, index}
                <div class="flex gap-3.5 border-b border-[#f0ede7] py-3.5">
                  <span class="shrink-0 pt-0.75 font-mono text-xs text-[#a8acb1]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div class="min-w-0">
                    <span class="font-serif text-[15.5px] leading-[1.6] text-[#1f2225]">
                      {item.text}
                    </span>
                    {@render citeChips(item.sourceIds)}
                  </div>
                </div>
              {/each}
            </section>
          {/if}

          {#if equityPresentation === undefined && caseSections.length > 0}
            <CaseCards items={caseSections} sectionKey="cases" {citeChips} {bindSection} />
          {/if}

          {#if snapshot !== undefined && equityPresentation === undefined}
            <MarketSnapshot
              {snapshot}
              {snapshotTradingViewUrl}
              {forecastHorizons}
              sectionKey="snapshot"
              {bindSection}
            />
          {/if}

          {#if showForecastsSection}
            <ObservableForecasts
              {forecastItems}
              {groupedForecastItems}
              {forecastStats}
              {targetHealth}
              assetClass={detail.summary.assetClass ?? ""}
              {citeChips}
              {bindSection}
              {onOpenInstrument}
            />
          {/if}

          {#if scenarioItems.length > 0}
            <section {@attach bindSection("scenarios")} class="mt-8.5 scroll-mt-5">
              {@render sectionHeading("Scenarios")}
              <div class="mt-3.5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {#each scenarioItems as scenario}
                  <div class="rounded-lg border border-border bg-card px-4 py-3.5">
                    <div class="text-[12.5px] font-semibold text-foreground">
                      {scenario.name}
                    </div>
                    <div class="mt-2 font-serif text-[13px] leading-[1.55] text-[#45494e]">
                      {scenario.description}
                    </div>
                    {@render citeChips(scenario.sourceIds)}
                  </div>
                {/each}
              </div>
            </section>
          {/if}

          {#if valuationWorkbench !== undefined}
            <ValuationWorkbench
              workbench={valuationWorkbench}
              excludedPeerRows={valuationWorkbench.excludedPeerRows}
              sectionKey="valuationWorkbench"
              {citeChips}
              {bindSection}
            />
          {/if}

          {#if reverseDcf !== undefined}
            <ReverseDcf {reverseDcf} sectionKey="reverseDcf" {bindSection} />
          {/if}

          {#if peerImpliedRange !== undefined}
            <PeerImpliedRange
              range={peerImpliedRange}
              sectionKey="peerImpliedRange"
              {bindSection}
            />
          {/if}

          {#if equityPresentation !== undefined}
            {@render earningsConsensusSection()}
          {/if}

          {#if equityPresentation !== undefined}
            <EquityMetrics
              keyDatedMetrics={equityPresentation.advanced.keyDatedMetrics}
              miniCharts={equityPresentation.advanced.miniCharts}
              financialLensDrivers={equityPresentation.advanced.financialLensDrivers}
              sectionKey="equityMetrics"
              {citeChips}
              {bindSection}
            />
          {/if}

          {#if financialLensGroups.length > 0}
            <FinancialLensStats
              groups={financialLensGroups}
              sectionKey="financialLensStats"
              {bindSection}
            />
          {/if}

          {#if fundamentalHistory !== undefined}
            <FundamentalHistory
              history={fundamentalHistory}
              sectionKey="fundamentalHistory"
              {bindSection}
            />
          {/if}

          {#if equityPresentation?.advanced.balanceSheetHistory !== undefined}
            <BalanceSheetHistory
              history={equityPresentation.advanced.balanceSheetHistory}
              sectionKey="balanceSheetHistory"
              {citeChips}
              {bindSection}
            />
          {/if}

          {#if equityPresentation?.advanced.capitalReturnHistory !== undefined}
            <CapitalReturnHistory
              history={equityPresentation.advanced.capitalReturnHistory}
              sectionKey="capitalReturnHistory"
              {citeChips}
              {bindSection}
            />
          {/if}

          {#if (equityPresentation?.advanced.analystEstimateDistributions.length ?? 0) > 0}
            <AnalystEstimateDistributions
              distributions={equityPresentation?.advanced.analystEstimateDistributions ?? []}
              sectionKey="analystEstimateDistributions"
              {citeChips}
              {sectionHeading}
              {bindSection}
            />
          {/if}

          {#if extendedEvidence.length > 0}
            <ExtendedEvidence
              items={extendedEvidence}
              revenueBasisLabel={peerImpliedRange?.revenueBasisLabel}
              report={detail.report}
              sectionKey="extendedEvidence"
              {citeChips}
              {sectionHeading}
              {bindSection}
            />
          {/if}

          {#if webSubjectProfile !== undefined}
            <WebSubjectProfile profile={webSubjectProfile} {citeChips} {bindSection} />
          {/if}

          {#if businessFramework !== undefined}
            <BusinessFramework framework={businessFramework} {citeChips} {bindSection} />
          {/if}

          {#if metricSections !== undefined}
            <MetricSections sections={metricSections} {citeChips} {bindSection} />
          {/if}

          {#if appendixCompleteness !== undefined}
            <EquityCompleteness
              completeness={appendixCompleteness}
              sectionKey="equityCompleteness"
              {citeChips}
              {bindSection}
            />
          {/if}

          {#if historicalAudit !== undefined}
            <section {@attach bindSection("history")} class="mt-8.5 scroll-mt-5">
              <div class="flex items-baseline justify-between border-b border-border pb-2">
                <span
                  class="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted-foreground"
                >
                  Historical context audit
                </span>
                <span class="font-mono text-[10px] text-[#a8acb1]">
                  trace.json selection counts
                </span>
              </div>
              <div class="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {#each
                  [
                    ["Scanned", historicalAudit.scannedRunCount],
                    ["Candidates", historicalAudit.candidateRunCount],
                    ["Selected", historicalAudit.selectedRunCount],
                    ["Recent", historicalAudit.recentSelectedCount],
                    ["Anchors", historicalAudit.anchorSelectedCount],
                    ["Same symbol", historicalAudit.sameSymbolSelectedCount],
                    ["Spotlight", historicalAudit.spotlightSymbolSelectedCount],
                    ["Same subject", historicalAudit.sameSubjectSelectedCount],
                    ["Same horizon", historicalAudit.sameHorizonSelectedCount],
                    ["Cross horizon", historicalAudit.crossHorizonSelectedCount],
                    ["Resolved miss runs", historicalAudit.resolvedMissRunCount],
                    ["Miss-correction", historicalAudit.missCorrectionSelectedCount],
                    ["Gaps", historicalAudit.gapCount],
                  ] as row
                }
                  <div class="rounded-md border border-border bg-secondary px-3 py-2">
                    <div class="font-mono text-[15px] font-medium text-foreground">
                      {row[1]}
                    </div>
                    <div class="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                      {row[0]}
                    </div>
                  </div>
                {/each}
              </div>
            </section>
          {/if}
        {/snippet}

        {#snippet reportTail()}
          {#if equityPresentation !== undefined || showGapsSection}
            <CoverageGapsAdvanced
              gaps={splitGaps}
              uppercaseTriage={equityPresentation !== undefined}
              financialCoreStatus={equityPresentation?.defaultView.financialCoreStatus}
              sectionKey="gaps"
              {bindSection}
            />
          {/if}

          {#if reportMarkdown !== undefined}
            <section {@attach bindSection("rawMarkdown")} class="mt-8.5 scroll-mt-5">
              {@render sectionHeading("Raw markdown")}
              <pre
                class="mt-3.5 max-h-130 overflow-auto rounded-lg bg-[#16181a] p-4.5 font-mono text-xs leading-relaxed text-[#c7cdd4]"
                >{reportMarkdown}</pre>
            </section>
          {/if}
        {/snippet}

        {#if equityPresentation === undefined}
          <aside class="sticky top-6 hidden h-fit pt-1 xl:block">
            <div class="font-mono text-[10px] tracking-[0.08em] text-[#a8acb1]">ON THIS PAGE</div>
            <div class="mt-2.5 flex flex-col gap-0.5 border-l border-border">
              {#each tocEntries as entry, index}
                {#if
                  reportDetail === "advanced" &&
                  entry.advancedOnly &&
                  tocEntries.findIndex((candidate) => candidate.advancedOnly) === index
                }
                  <div class="mx-3 my-1 border-t border-border" aria-hidden="true"></div>
                {/if}
                <button
                  class="-ml-px border-l-2 border-transparent py-1 pl-3 text-left text-xs text-[#5c6066] transition hover:border-[#9fc2c8] hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  type="button"
                  onclick={() => scrollToSection(entry.key)}
                >
                  {entry.label}
                </button>
              {/each}
            </div>
            <div class="mt-5.5 border-t border-border pt-3.5 text-[11.5px] text-[#5c6066]">
              Every claim carries its source IDs. Hover a chip to preview; click to open Sources.
            </div>
          </aside>
        {/if}
      </div>
    {:else if activeTab === "runs" && hasInstrument}
      <InstrumentRunHistory
        {runs}
        {pinnedRunIds}
        assetClass={detail.summary.assetClass ?? ""}
        symbol={detail.summary.symbol ?? ""}
        currentRunId={detail.summary.runId}
        {onOpenRun}
        {onOpenInstrument}
      />
    {:else if activeTab === "sources"}
      <RunSourcesTable {sourceItems} {highlightSourceId} />
    {:else if activeTab === "data"}
      <div class="mt-6" data-section="dataSegments">
        <div class="inline-flex overflow-hidden rounded-md border border-border bg-card">
          {#each DATA_SEGMENTS as segment}
            <button
              class="border-r border-[#f0ede7] px-4 py-1.5 text-xs font-medium transition last:border-r-0 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring {dataSegment ===
              segment
                ? 'bg-sidebar text-white'
                : 'bg-transparent text-[#5c6066]'}"
              type="button"
              onclick={() => (dataSegment = segment)}
            >
              {SEGMENT_LABELS[segment]}
            </button>
          {/each}
        </div>
        <div class="mt-3 max-h-[75vh] overflow-auto rounded-lg bg-[#16181a] px-5 py-4.5">
          <pre class="font-mono text-xs leading-relaxed text-[#c7cdd4]">{dataContent}</pre>
        </div>
      </div>
    {:else if activeTab === "files"}
      <RunFileBrowser {detail} {selectedFile} {fileContent} {onLoadFile} />
    {/if}

    <!-- Kept mounted across tab switches so the conversation is not reset. -->
    <div class={activeTab === "chat" ? "" : "hidden"} data-section="chat">
      <RunChat runId={detail.summary.runId} />
    </div>
  </div>

  {#if cite !== null}
    <div
      class="pointer-events-none fixed z-50 w-72 rounded-lg border border-input bg-popover px-3.75 py-3 shadow-[0_6px_24px_rgba(26,28,30,0.14)]"
      style="left: {cite.x}px; top: {cite.y}px"
      role="tooltip"
    >
      <div class="flex items-center gap-2">
        <span
          class="rounded border border-[#cfe0e3] bg-accent px-1.5 font-mono text-[10px] text-primary"
        >
          {cite.id}
        </span>
        <span class="font-mono text-[10px] text-muted-foreground">
          {cite.kind} · {cite.provider}
        </span>
      </div>
      <div class="mt-2 text-[12.5px] font-medium leading-snug text-popover-foreground">
        {cite.title}
      </div>
      <div class="mt-2 text-[11px] text-muted-foreground">Click chip to open in Sources</div>
    </div>
  {/if}
{/if}
