import { createEffect, createSignal, For, Show } from "solid-js";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Play,
  RotateCcw,
  Settings2,
  Square,
  XCircle,
} from "lucide-solid";
import { Badge, Button } from "../ui";
import { cn } from "../../lib/utils";
import { buildProxyUrl } from "./base";
import { JsonViewer } from "./JsonViewer";

export type ScriptOption = {
  key: string;
  label: string;
  type: "boolean" | "string" | "number";
  default?: boolean | string | number;
  placeholder?: string;
  description?: string;
};
export type ScriptDef = {
  id: string;
  title: string;
  description: string;
  endpoint: string;
  options?: ScriptOption[];
  confirmRequired?: boolean;
};
type JobStatus = "idle" | "starting" | "running" | "success" | "error" | "cancelled";
type LogLine = {
  level: string;
  stage?: string;
  message: string;
  timestamp: string;
};

function formatElapsed(ms: number) {
  if (ms < 1000) return `${ms}ms`;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}.${Math.floor((ms % 1000) / 100)}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${s % 60}s`;
}
function formatTime(ts: string) {
  const d = new Date(ts);
  if (isNaN(d.getTime())) return ts;
  return d.toLocaleTimeString("en-GB", { hour12: false });
}

export function ScriptRunnerCard(props: { script: ScriptDef; base: () => string }) {
  const [status, setStatus] = createSignal<JobStatus>("idle");
  const [elapsedMs, setElapsedMs] = createSignal(0);
  const [logs, setLogs] = createSignal<LogLine[]>([]);
  const [result, setResult] = createSignal<unknown>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [opts, setOpts] = createSignal<Record<string, string | number | boolean>>(
    Object.fromEntries(
      (props.script.options ?? []).flatMap((o) =>
        o.default !== undefined ? [[o.key, o.default]] : [],
      ),
    ),
  );
  const [showSettings, setShowSettings] = createSignal(false);
  let logRef: HTMLDivElement | undefined;
  let abort: AbortController | null = null;
  let ticker: ReturnType<typeof setInterval> | null = null;
  let startTs: number | null = null;

  createEffect(() => {
    logs();
    if (logRef) logRef.scrollTop = logRef.scrollHeight;
  });

  function stopTicker() {
    if (ticker) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  async function run() {
    if (
      props.script.confirmRequired &&
      !window.confirm(`Run "${props.script.title}"? This may take a while.`)
    )
      return;
    abort?.abort();
    abort = new AbortController();
    const { signal } = abort;
    startTs = Date.now();
    setElapsedMs(0);
    setStatus("starting");
    setError(null);
    setResult(null);
    setLogs([]);
    stopTicker();
    ticker = setInterval(() => {
      if (startTs != null) setElapsedMs(Date.now() - startTs);
    }, 100);

    const url = buildProxyUrl(props.base(), props.script.endpoint);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ options: opts() }),
        signal,
      });
      if (!res.ok || !res.body) {
        const text = await res.text().catch(() => "");
        setStatus("error");
        setError(`HTTP ${res.status}: ${text || res.statusText}`);
        return;
      }
      setStatus("running");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalResult: unknown = null;
      signal.addEventListener("abort", () => reader.cancel());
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
            const field = line.slice(0, colon).trim();
            const val = line.slice(colon + 1).trimStart();
            if (field === "data") data = data ? data + "\n" + val : val;
          }
          if (!data) continue;
          try {
            const payload = JSON.parse(data);
            if (payload.type === "log") {
              setLogs((prev) =>
                [
                  ...prev,
                  {
                    level: payload.level ?? "info",
                    stage: payload.stage,
                    message: payload.message ?? "",
                    timestamp: payload.timestamp ?? new Date().toISOString(),
                  },
                ].slice(-2000),
              );
            } else if (payload.type === "result") {
              finalResult = payload.data;
            } else if (payload.type === "error") {
              setStatus("error");
              setError(payload.message ?? "Script error");
            } else if (payload.type !== "done") {
              setLogs((prev) =>
                [
                  ...prev,
                  { level: "info", message: data, timestamp: new Date().toISOString() },
                ].slice(-2000),
              );
            }
          } catch {
            setLogs((prev) =>
              [
                ...prev,
                { level: "stdout", message: data, timestamp: new Date().toISOString() },
              ].slice(-2000),
            );
          }
        }
      }
      setResult(finalResult);
      setStatus((prev) => (prev === "error" || prev === "cancelled" ? prev : "success"));
    } catch (err) {
      if ((err as Error).name === "AbortError") setStatus("cancelled");
      else {
        setStatus("error");
        setError((err as Error).message ?? String(err));
      }
    } finally {
      stopTicker();
      if (startTs != null) setElapsedMs(Date.now() - startTs);
    }
  }
  function cancel() {
    abort?.abort();
    setStatus("cancelled");
  }
  function reset() {
    abort?.abort();
    setStatus("idle");
    setElapsedMs(0);
    setLogs([]);
    setResult(null);
    setError(null);
  }

  return (
    <div class="rounded-xl border bg-card text-card-foreground shadow-sm">
      <div class="flex flex-col gap-3 border-b p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-base font-semibold leading-none">{props.script.title}</h3>
              <Show when={["starting", "running"].includes(status())} fallback={
                status() === "success" ? <Badge class="gap-1 bg-green-600"><CheckCircle2 class="h-3 w-3" /> Success</Badge> :
                status() === "error" ? <Badge variant="destructive" class="gap-1"><XCircle class="h-3 w-3" /> Error</Badge> :
                status() === "cancelled" ? <Badge variant="outline" class="gap-1"><AlertCircle class="h-3 w-3" /> Cancelled</Badge> :
                <Badge variant="outline">Idle</Badge>
              }>
                <Badge variant="secondary" class="gap-1">
                  <Loader2 class="h-3 w-3 animate-spin" />
                  {status() === "starting" ? "Starting" : "Running"}
                </Badge>
              </Show>
              <Badge variant="outline" class="font-mono text-[10px]">POST {props.script.endpoint}</Badge>
            </div>
            <p class="text-sm text-muted-foreground">{props.script.description}</p>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <Show when={(props.script.options?.length ?? 0) > 0}>
              <Button size="sm" variant="ghost" onClick={() => setShowSettings((v) => !v)}>
                <Settings2 class="h-3.5 w-3.5" />
              </Button>
            </Show>
            <Button size="sm" onClick={run} disabled={["starting", "running"].includes(status())}>
              <Play class="h-3.5 w-3.5" /> Run
            </Button>
            <Show when={["starting", "running"].includes(status())}>
              <Button size="sm" variant="destructive" onClick={cancel}>
                <Square class="h-3.5 w-3.5" /> Cancel
              </Button>
            </Show>
            <Show when={["success", "error", "cancelled"].includes(status())}>
              <Button size="sm" variant="ghost" onClick={reset}>
                <RotateCcw class="h-3.5 w-3.5" /> Reset
              </Button>
            </Show>
          </div>
        </div>
        <Show when={showSettings()}>
          <div class="grid grid-cols-1 gap-3 rounded-md border bg-muted/30 p-3 md:grid-cols-2">
            <For each={props.script.options ?? []}>
              {(o) => (
                <div class="space-y-1">
                  <label class="flex items-center justify-between text-xs font-medium">
                    <span>{o.label}</span>
                    {o.type === "boolean" && (
                      <input
                        type="checkbox"
                        checked={Boolean(opts()[o.key])}
                        onChange={(e) => setOpts({ ...opts(), [o.key]: e.currentTarget.checked })}
                      />
                    )}
                  </label>
                  {o.type !== "boolean" && (
                    <input
                      type={o.type === "number" ? "number" : "text"}
                      value={String(opts()[o.key] ?? "")}
                      placeholder={o.placeholder}
                      onChange={(e) => {
                        const raw = e.currentTarget.value;
                        setOpts({ ...opts(), [o.key]: o.type === "number" ? Number(raw) : raw });
                      }}
                      class="w-full rounded-md border bg-background px-2 py-1 font-mono text-xs"
                    />
                  )}
                  {o.description && <p class="text-[10px] text-muted-foreground">{o.description}</p>}
                </div>
              )}
            </For>
          </div>
        </Show>
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>{["starting", "running"].includes(status()) ? "Streaming live output..." : "Idle"}</span>
          <span class="font-mono">{formatElapsed(elapsedMs())}</span>
        </div>
        <Show when={error()}>
          <div class="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error()}
          </div>
        </Show>
      </div>
      <div ref={logRef} class="max-h-80 overflow-y-auto bg-zinc-950 p-3 font-mono text-[11px] leading-snug text-zinc-100">
        <Show when={logs().length > 0} fallback={<p class="italic text-zinc-500">No output yet. Click Run to start the script.</p>}>
          <For each={logs()}>
            {(l) => (
              <div class="flex gap-2">
                <span class="shrink-0 text-zinc-500">{formatTime(l.timestamp)}</span>
                {l.stage && <span class="shrink-0 text-cyan-400">[{l.stage}]</span>}
                <span class={cn(
                  l.level === "error" && "text-red-400",
                  l.level === "warn" && "text-yellow-300",
                  l.level === "success" && "text-green-400",
                  l.level === "debug" && "text-zinc-400",
                  l.level === "stderr" && "text-orange-300",
                  ["info", "stdout"].includes(l.level) && "text-zinc-100",
                )}>{l.message}</span>
              </div>
            )}
          </For>
        </Show>
      </div>
      <Show when={result() != null}>
        <div class="border-t p-5">
          <h4 class="mb-2 text-xs font-medium text-muted-foreground">Result</h4>
          <JsonViewer data={result()} maxHeight="240px" />
        </div>
      </Show>
    </div>
  );
}
