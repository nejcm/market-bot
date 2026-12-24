import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { Component } from "svelte";
import { compile, compileModule } from "svelte/compiler";
import { render } from "svelte/server";
import type { ReportDetail } from "../../app/client/app-settings";
import type { ProviderHealthDetail, RunDetail } from "../../app/types";
import type { RunSummary } from "../../src/run-artifact-index-types";

const libRoot = resolve(import.meta.dir, "../../app/client/lib");
Bun.plugin({
  name: "svelte-server-test-loader",
  setup(build) {
    build.onResolve({ filter: /^\$lib\//u }, ({ path }) => {
      const candidate = resolve(libRoot, path.slice("$lib/".length));
      if (existsSync(candidate)) {
        return { path: candidate };
      }
      const typescriptCandidate = candidate.endsWith(".js")
        ? `${candidate.slice(0, -3)}.ts`
        : `${candidate}/index.ts`;
      return { path: typescriptCandidate };
    });
    build.onLoad({ filter: /\.svelte\.js$/u }, async ({ path }) => ({
      contents: compileModule(await Bun.file(path).text(), { filename: path, generate: "server" })
        .js.code,
      loader: "js",
    }));
    build.onLoad({ filter: /\.svelte$/u }, async ({ path }) => {
      const source = path.endsWith("run-chat.svelte") ? "<div></div>" : await Bun.file(path).text();
      return {
        contents: compile(source, { filename: path, generate: "server" }).js.code,
        loader: "js",
      };
    });
  },
});

// Props cross a JSON boundary in the console, so undefined fields must drop here too.
function throughJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

async function renderComponent(path: string, props: Record<string, unknown>): Promise<string> {
  const module = (await import(path)) as { readonly default: Component<Record<string, unknown>> };
  // Browsers collapse whitespace, and the formatter moves line breaks inside template text.
  return render(module.default, { props }).body.replaceAll(/\s+/gu, " ");
}

export function renderHealthView(providerHealth: ProviderHealthDetail): Promise<string> {
  return renderComponent("../../app/client/components/health-view.svelte", {
    providerHealth: throughJson(providerHealth),
  });
}

export function renderRunWorkspaceComponent(
  detail: RunDetail,
  reportDetail: ReportDetail = "simple",
  activeTab = "report",
  showSources = false,
  runs: readonly RunSummary[] = [],
): Promise<string> {
  return renderComponent("../../app/client/components/run-workspace.svelte", {
    activeTab,
    reportDetail,
    showSources,
    detail: throughJson(detail),
    loadingDetail: false,
    runs: throughJson(runs),
    selectedFile: "",
    fileContent: "",
    highlightSourceId: "",
    pinned: false,
    pinnedRunIds: new Set<string>(),
    onTabChange: () => {},
    onLoadFile: () => {},
    onGoHome: () => {},
    onOpenRun: () => {},
    onHighlightSource: () => {},
    onOpenInstrument: () => {},
    onTogglePin: () => {},
    watchlists: [],
    watchlistLoadError: "",
    onWatchlistChanged: () => {},
    onOpenWatchlists: () => {},
  });
}
