import { createEffect, createSignal, For, onMount, Show } from "solid-js";
import {
  CheckCircle2,
  FileText,
  Filter,
  Loader2,
  RotateCcw,
  Wrench,
} from "lucide-solid";
import { Badge, Button } from "../ui";
import { cn } from "../../lib/utils";
import { JsonViewer } from "./JsonViewer";
import { BaseUrlSelector } from "./BaseUrlSelector";
import { baseUrl, buildProxyUrl, initBaseUrl } from "./base";

type ReportSummary = {
  gymsScanned: number;
  suspiciousZerosFound: number;
  fixesProposed: number;
  fixesApplied: number;
};
type RepairProposal = {
  gymName: string;
  localTimestamp: string;
  originalCount: number;
  repairedCount: number;
  originalPercentage: number;
  repairedPercentage: number;
  anomalyScore: number;
  confidence: "high" | "medium" | "low";
  repairMethod: string;
};
type ReportFile = {
  filename: string;
  generatedAt: string;
  mode: "dry-run" | "apply";
  summary: ReportSummary;
  proposalCount: number;
};
type FullReport = ReportFile & { proposals: RepairProposal[] };

export default function AdminReports() {
  onMount(initBaseUrl);
  const [reports, setReports] = createSignal<ReportFile[]>([]);
  const [selected, setSelected] = createSignal<string | null>(null);
  const [full, setFull] = createSignal<FullReport | null>(null);
  const [loadingList, setLoadingList] = createSignal(false);
  const [loadingFull, setLoadingFull] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [confidenceFilter, setConfidenceFilter] = createSignal<"all" | "high" | "medium" | "low">("all");
  const [search, setSearch] = createSignal("");
  let detailRequest = 0;

  async function fetchList() {
    setLoadingList(true);
    setError(null);
    try {
      const res = await fetch(buildProxyUrl(baseUrl(), "/admin/logs/reports"));
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      const json = await res.json();
      const data = (json?.data ?? json) as ReportFile[];
      setReports(data);
      if (data.length === 0) {
        setSelected(null);
        setFull(null);
      } else if (!selected() || !data.some((r) => r.filename === selected())) {
        setSelected(data[0].filename);
      }
    } catch (e) {
      setError(`${(e as Error).message}\nURL: ${buildProxyUrl(baseUrl(), "/admin/logs/reports")}`);
    } finally {
      setLoadingList(false);
    }
  }
  async function fetchOne(filename: string) {
    const request = ++detailRequest;
    setLoadingFull(true);
    setError(null);
    setFull(null);
    try {
      const res = await fetch(
        buildProxyUrl(baseUrl(), `/admin/logs/reports/${encodeURIComponent(filename)}`),
        { signal: AbortSignal.timeout(15000) },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (request === detailRequest) setFull((json?.data ?? json) as FullReport);
    } catch (e) {
      if (request === detailRequest) setError((e as Error).message);
    } finally {
      if (request === detailRequest) setLoadingFull(false);
    }
  }

  onMount(() => {
    void fetchList();
  });
  createEffect(() => {
    const chosen = selected();
    baseUrl();
    if (chosen) void fetchOne(chosen);
  });

  const filteredProposals = () =>
    (full()?.proposals ?? []).filter((p) => {
      if (confidenceFilter() !== "all" && p.confidence !== confidenceFilter()) return false;
      if (search() && !p.gymName.toLowerCase().includes(search().toLowerCase())) return false;
      return true;
    });

  return (
    <div class="space-y-6">
      <BaseUrlSelector />
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Stat Audit Reports</h1>
        <p class="text-sm text-muted-foreground">
          Repair reports from <code>bun run audit:dropouts</code> — files in <code>reports/</code>.
        </p>
      </div>

      <section class="rounded-xl border bg-card p-6">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-semibold leading-none tracking-tight">Reports</h2>
            <p class="mt-1 text-sm text-muted-foreground">{reports().length} report file(s) found.</p>
          </div>
          <Button size="sm" variant="outline" onClick={fetchList} disabled={loadingList()}>
            {loadingList() ? <Loader2 class="h-3.5 w-3.5 animate-spin" /> : <RotateCcw class="h-3.5 w-3.5" />}
            Refresh
          </Button>
        </div>
        <Show when={error()}>
          <div class="mb-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error()}</div>
        </Show>
        <Show when={reports().length === 0 && !loadingList() && !error()}>
          <p class="text-sm italic text-muted-foreground">No reports yet. Run the Stat Audit script from the Diagnostics page.</p>
        </Show>
        <div class="flex flex-wrap gap-2">
          <For each={reports()}>
            {(r) => (
              <button
                type="button"
                onClick={() => setSelected(r.filename)}
                class={cn(
                  "rounded-md border px-3 py-2 text-left font-mono text-xs",
                  selected() === r.filename ? "border-primary bg-primary/10" : "hover:bg-muted/40",
                )}
              >
                <div class="flex items-center gap-2 font-semibold">
                  <FileText class="h-3 w-3" />
                  {r.filename}
                </div>
                <div class="text-muted-foreground">
                  {r.generatedAt} · {r.mode} · {r.proposalCount} proposal(s)
                </div>
              </button>
            )}
          </For>
        </div>
      </section>

      <Show when={full()}>
        {(report) => (
          <section class="rounded-xl border bg-card p-6">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 class="font-semibold leading-none tracking-tight">{report().filename}</h2>
                <p class="mt-1 text-sm text-muted-foreground">
                  Generated {report().generatedAt} · mode <Badge variant="outline">{report().mode}</Badge>
                </p>
              </div>
            </div>
            <div class="space-y-4">
              <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
                <SummaryStat label="Gyms scanned" value={report().summary.gymsScanned} />
                <SummaryStat label="Suspicious zeros" value={report().summary.suspiciousZerosFound} />
                <SummaryStat label="Fixes proposed" value={report().summary.fixesProposed} highlight />
                <SummaryStat label="Fixes applied" value={report().summary.fixesApplied} success={report().summary.fixesApplied > 0} />
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <select
                  value={confidenceFilter()}
                  onChange={(e) => setConfidenceFilter(e.currentTarget.value as "all" | "high" | "medium" | "low")}
                  class="h-8 rounded-md border bg-background px-2 text-xs"
                >
                  <option value="all">All confidence</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
                <input
                  placeholder="Filter gym name..."
                  value={search()}
                  onInput={(e) => setSearch(e.currentTarget.value)}
                  class="h-8 w-48 rounded-md border bg-background px-2 text-xs"
                />
                <Badge variant="outline" class="font-mono">{filteredProposals().length} / {report().proposals.length}</Badge>
              </div>
              <Show when={loadingFull()} fallback={
                filteredProposals().length === 0 ? (
                  <p class="text-sm italic text-muted-foreground">No proposals match the filters.</p>
                ) : (
                  <div class="overflow-hidden rounded-md border">
                    <table class="w-full text-xs">
                      <thead class="bg-muted/40 text-muted-foreground">
                        <tr>
                          <th class="px-3 py-2 text-left font-medium">Gym</th>
                          <th class="px-3 py-2 text-left font-medium">Timestamp</th>
                          <th class="px-3 py-2 text-right font-medium">Score</th>
                          <th class="px-3 py-2 text-right font-medium">Original</th>
                          <th class="px-3 py-2 text-right font-medium">Repaired</th>
                          <th class="px-3 py-2 text-left font-medium">Method</th>
                          <th class="px-3 py-2 text-left font-medium">Confidence</th>
                        </tr>
                      </thead>
                      <tbody>
                        <For each={filteredProposals()}>
                          {(p) => (
                            <tr class="border-t hover:bg-muted/20">
                              <td class="px-3 py-1.5 font-medium">{p.gymName}</td>
                              <td class="px-3 py-1.5 font-mono text-muted-foreground">{p.localTimestamp}</td>
                              <td class="px-3 py-1.5 text-right font-mono">
                                <Badge variant={p.anomalyScore > 60 ? "destructive" : "secondary"}>{p.anomalyScore.toFixed(1)}</Badge>
                              </td>
                              <td class="px-3 py-1.5 text-right font-mono">{p.originalCount} ({p.originalPercentage.toFixed(2)}%)</td>
                              <td class="px-3 py-1.5 text-right font-mono text-green-600 dark:text-green-400">{p.repairedCount} ({p.repairedPercentage.toFixed(2)}%)</td>
                              <td class="px-3 py-1.5 font-mono text-muted-foreground">{p.repairMethod}</td>
                              <td class="px-3 py-1.5">
                                <Badge variant={p.confidence === "high" ? "default" : p.confidence === "medium" ? "secondary" : "outline"}>{p.confidence}</Badge>
                              </td>
                            </tr>
                          )}
                        </For>
                      </tbody>
                    </table>
                  </div>
                )
              }>
                <p class="text-sm italic text-muted-foreground">Loading report...</p>
              </Show>
              <details class="mt-3">
                <summary class="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Show raw JSON</summary>
                <div class="mt-2">
                  <JsonViewer data={report()} maxHeight="400px" />
                </div>
              </details>
            </div>
          </section>
        )}
      </Show>
    </div>
  );
}

function SummaryStat(props: { label: string; value: number; highlight?: boolean; success?: boolean }) {
  return (
    <div class={cn(
      "rounded-md border p-3",
      props.highlight && "border-primary/40 bg-primary/5",
      props.success && "border-green-500/30 bg-green-500/5",
    )}>
      <div class="flex items-center gap-2 text-xs text-muted-foreground">
        {props.highlight ? <Wrench class="h-3.5 w-3.5" /> : props.success ? <CheckCircle2 class="h-3.5 w-3.5" /> : <Filter class="h-3.5 w-3.5" />}
        {props.label}
      </div>
      <div class="mt-1 font-mono text-2xl font-bold">{props.value.toLocaleString()}</div>
    </div>
  );
}
