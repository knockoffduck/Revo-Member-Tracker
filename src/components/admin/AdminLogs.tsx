import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import {
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  Trash2,
} from "lucide-solid";
import { Badge, Button, Input, Label } from "../ui";
import { cn } from "../../lib/utils";
import { JsonViewer } from "./JsonViewer";
import { BaseUrlSelector } from "./BaseUrlSelector";
import { baseUrl, buildProxyUrl, initBaseUrl } from "./base";

type ScrapeSession = {
  timestamp: string;
  gymCount: number;
  missingGyms: number;
  totalKnownGyms: number;
  data: Array<{
    name: string;
    member_count: number;
    percentage: number;
    state?: string;
    postcode?: number;
    size?: number;
    member_ratio?: number;
  }>;
};
type ServerLogLine = {
  level: string;
  stage?: string;
  message: string;
  timestamp: string;
};

function formatTime(ts: string) {
  const d = new Date(ts);
  if (isNaN(d.getTime())) return ts;
  return d.toLocaleTimeString("en-GB", { hour12: false });
}

export default function AdminLogs() {
  onMount(initBaseUrl);
  const [tab, setTab] = createSignal<"scrape" | "server">("scrape");
  return (
    <div class="space-y-6">
      <BaseUrlSelector />
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Logs</h1>
        <p class="text-sm text-muted-foreground">
          Inspect the rolling scrape log and tail the API server&apos;s live output.
        </p>
      </div>
      <div class="inline-flex h-9 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground">
        <button
          type="button"
          onClick={() => setTab("scrape")}
          class={cn("rounded-md px-3 py-1 text-sm font-medium", tab() === "scrape" && "bg-background text-foreground shadow")}
        >
          Scrape log
        </button>
        <button
          type="button"
          onClick={() => setTab("server")}
          class={cn("rounded-md px-3 py-1 text-sm font-medium", tab() === "server" && "bg-background text-foreground shadow")}
        >
          Server stream
        </button>
      </div>
      <Show when={tab() === "scrape"} fallback={<ServerLogStream />}>
        <ScrapeLogView />
      </Show>
    </div>
  );
}

function ScrapeLogView() {
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [sessions, setSessions] = createSignal<ScrapeSession[]>([]);
  const [selected, setSelected] = createSignal<number | null>(0);
  const [search, setSearch] = createSignal("");

  async function fetchLog() {
    setLoading(true);
    setError(null);
    const url = buildProxyUrl(baseUrl(), "/admin/logs/scrape");
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      const json = await res.json();
      const data = (json?.data ?? json) as ScrapeSession[];
      setSessions(data);
      setSelected(0);
    } catch (e) {
      setError(`${(e as Error).message}\nURL: ${url}`);
    } finally {
      setLoading(false);
    }
  }
  onMount(() => void fetchLog());

  const filtered = () => {
    const session = sessions()[selected() ?? 0];
    if (!session) return [];
    const q = search().toLowerCase();
    return session.data.filter(
      (g) => !q || g.name.toLowerCase().includes(q) || g.state?.toLowerCase().includes(q),
    );
  };

  return (
    <>
      <section class="rounded-xl border bg-card p-6">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-semibold leading-none tracking-tight">Rolling scrape log</h2>
            <p class="mt-1 text-sm text-muted-foreground">
              Backend file: <code>logs/updated_stats.json</code> — last {sessions().length} scrape session(s).
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={fetchLog} disabled={loading()}>
            {loading() ? <Loader2 class="h-3.5 w-3.5 animate-spin" /> : <RotateCcw class="h-3.5 w-3.5" />}
            Refresh
          </Button>
        </div>
        <Show when={error()}>
          <div class="mb-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error()}
          </div>
        </Show>
        <Show when={sessions().length === 0 && !loading() && !error()}>
          <p class="text-sm italic text-muted-foreground">No sessions found.</p>
        </Show>
        <Show when={sessions().length > 0}>
          <div class="flex flex-wrap gap-2">
            <For each={sessions()}>
              {(s, i) => (
                <button
                  type="button"
                  onClick={() => setSelected(i())}
                  class={cn(
                    "rounded-md border px-3 py-2 text-left font-mono text-xs",
                    selected() === i() ? "border-primary bg-primary/10" : "hover:bg-muted/40",
                  )}
                >
                  <div class="font-semibold">{s.timestamp}</div>
                  <div class="text-muted-foreground">
                    {s.gymCount} scraped · {s.missingGyms} missing · {s.totalKnownGyms} known
                  </div>
                </button>
              )}
            </For>
          </div>
        </Show>
      </section>

      <Show when={sessions()[selected() ?? 0]}>
        {(session) => (
          <section class="rounded-xl border bg-card p-6">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 class="font-semibold leading-none tracking-tight">Session {session().timestamp}</h2>
                <p class="mt-1 text-sm text-muted-foreground">
                  {session().gymCount} gyms scraped · {session().missingGyms} missing
                </p>
              </div>
              <div class="relative">
                <Search class="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Filter gyms..."
                  value={search()}
                  onInput={(e) => setSearch(e.currentTarget.value)}
                  class="h-8 w-48 pl-7 text-xs"
                />
              </div>
            </div>
            <div class="overflow-hidden rounded-md border">
              <table class="w-full text-xs">
                <thead class="bg-muted/40 text-muted-foreground">
                  <tr>
                    <th class="px-3 py-2 text-left font-medium">Gym</th>
                    <th class="px-3 py-2 text-left font-medium">State</th>
                    <th class="px-3 py-2 text-right font-medium">Size (m²)</th>
                    <th class="px-3 py-2 text-right font-medium">Members</th>
                    <th class="px-3 py-2 text-right font-medium">%</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={filtered()}>
                    {(g) => (
                      <tr class="border-t hover:bg-muted/20">
                        <td class="px-3 py-1.5 font-medium">{g.name}</td>
                        <td class="px-3 py-1.5 text-muted-foreground">{g.state || "—"}</td>
                        <td class="px-3 py-1.5 text-right font-mono">{g.size ?? 0}</td>
                        <td class="px-3 py-1.5 text-right font-mono">
                          <Badge variant={g.member_count === 0 ? "outline" : "secondary"}>{g.member_count}</Badge>
                        </td>
                        <td class="px-3 py-1.5 text-right font-mono">{g.percentage.toFixed(2)}%</td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </div>
            <details class="mt-3">
              <summary class="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Show raw JSON</summary>
              <div class="mt-2">
                <JsonViewer data={session()} maxHeight="320px" />
              </div>
            </details>
          </section>
        )}
      </Show>
    </>
  );
}

function ServerLogStream() {
  const [lines, setLines] = createSignal<ServerLogLine[]>([]);
  const [streaming, setStreaming] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [filter, setFilter] = createSignal("");
  let abort: AbortController | null = null;
  let logRef: HTMLDivElement | undefined;

  createEffect(() => {
    lines();
    if (logRef) logRef.scrollTop = logRef.scrollHeight;
  });
  onCleanup(() => abort?.abort());

  async function start() {
    abort?.abort();
    const controller = new AbortController();
    abort = controller;
    setError(null);
    setLines([]);
    setStreaming(true);
    try {
      const url = buildProxyUrl(baseUrl(), "/admin/logs/stream");
      const res = await fetch(url, {
        method: "GET",
        headers: { Accept: "text/event-stream" },
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const text = await res.text().catch(() => "");
        setError(`HTTP ${res.status}: ${text || res.statusText}`);
        setStreaming(false);
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      controller.signal.addEventListener("abort", () => reader.cancel());
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buffer.indexOf("\n\n")) !== -1) {
          const raw = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          let data = "";
          for (const line of raw.split("\n")) {
            if (line.startsWith(":")) continue;
            const colon = line.indexOf(":");
            if (colon === -1) continue;
            if (line.slice(0, colon).trim() === "data") {
              const val = line.slice(colon + 1).trimStart();
              data = data ? data + "\n" + val : val;
            }
          }
          if (!data) continue;
          try {
            const payload = JSON.parse(data);
            setLines((prev) =>
              [
                ...prev,
                {
                  level: payload.level ?? "stdout",
                  stage: payload.stage,
                  message: payload.message ?? data,
                  timestamp: payload.timestamp ?? new Date().toISOString(),
                },
              ].slice(-5000),
            );
          } catch {
            setLines((prev) =>
              [
                ...prev,
                { level: "stdout", message: data, timestamp: new Date().toISOString() },
              ].slice(-5000),
            );
          }
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setStreaming(false);
    }
  }
  function stop() {
    abort?.abort();
    setStreaming(false);
  }
  const filtered = () => {
    const q = filter().toLowerCase();
    return q
      ? lines().filter((l) => (l.message + (l.stage ?? "")).toLowerCase().includes(q))
      : lines();
  };

  return (
    <section class="rounded-xl border bg-card p-6">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="font-semibold leading-none tracking-tight">
            <ScrollText class="mr-1 inline h-4 w-4" /> Server log stream
          </h2>
          <p class="mt-1 text-sm text-muted-foreground">
            Tail of the API server&apos;s stdout/stderr via SSE. Lines stream as they are emitted.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Input placeholder="Filter..." value={filter()} onInput={(e) => setFilter(e.currentTarget.value)} class="h-8 w-40 text-xs" />
          {streaming() ? (
            <Button size="sm" variant="destructive" onClick={stop}><Pause class="h-3.5 w-3.5" /> Pause</Button>
          ) : (
            <Button size="sm" onClick={start}><Play class="h-3.5 w-3.5" /> Start</Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setLines([])} disabled={lines().length === 0}>
            <Trash2 class="h-3.5 w-3.5" /> Clear
          </Button>
        </div>
      </div>
      <Show when={error()}>
        <div class="mb-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error()}</div>
      </Show>
      <div class="mb-2 flex items-center gap-2">
        <Label class="text-xs">{lines().length} line(s)</Label>
        <Show when={streaming()}>
          <Badge variant="secondary" class="gap-1"><Loader2 class="h-3 w-3 animate-spin" /> Live</Badge>
        </Show>
      </div>
      <div ref={logRef} class="max-h-[600px] overflow-y-auto rounded-md border bg-zinc-950 p-3 font-mono text-[11px] leading-snug text-zinc-100">
        <Show when={lines().length > 0} fallback={
          <p class="italic text-zinc-500">
            {streaming() ? "Connected. Waiting for the next log event..." : "No lines yet. Click Start to begin streaming."}
          </p>
        }>
          <For each={filtered()}>
            {(l) => (
              <div class="flex gap-2">
                <span class="shrink-0 text-zinc-500">{formatTime(l.timestamp)}</span>
                {l.stage && <span class="shrink-0 text-cyan-400">[{l.stage}]</span>}
                <span class={cn(
                  l.level === "error" && "text-red-400",
                  l.level === "warn" && "text-yellow-300",
                  l.level === "success" && "text-green-400",
                  l.level === "stderr" && "text-orange-300",
                  ["info", "stdout"].includes(l.level) && "text-zinc-100",
                )}>{l.message}</span>
              </div>
            )}
          </For>
        </Show>
      </div>
    </section>
  );
}
