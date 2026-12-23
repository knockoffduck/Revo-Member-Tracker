import { createSignal, For, Show, type JSX } from "solid-js";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Play,
  RotateCcw,
  Square,
  XCircle,
} from "lucide-solid";
import { Badge, Button } from "../ui";
import { cn } from "../../lib/utils";
import { buildProxyUrl } from "./base";
import { JsonViewer } from "./JsonViewer";

export type ApiCallStatus = "idle" | "running" | "success" | "error" | "cancelled";
type LogEvent = {
  level: "info" | "warn" | "error" | "success" | "debug";
  stage?: string;
  message: string;
  timestamp?: string;
};
type ProgressInfo = {
  phase?: string;
  current?: number;
  total?: number;
  percent?: number;
  message?: string;
};

function formatElapsed(ms: number) {
  if (ms < 1000) return `${ms}ms`;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}.${Math.floor((ms % 1000) / 100)}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${s % 60}s`;
}
function formatLogTime(ts?: string) {
  if (!ts) return "";
  const d = new Date(ts);
  if (isNaN(d.getTime())) return ts;
  return d.toLocaleTimeString("en-GB", { hour12: false });
}

export function ApiCallCard(props: {
  title: string;
  description: string;
  endpoint: string;
  base: () => string;
  method?: "GET" | "POST";
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  streamSse?: boolean;
  controls?: JSX.Element;
  children?: JSX.Element;
}) {
  const [status, setStatus] = createSignal<ApiCallStatus>("idle");
  const [elapsedMs, setElapsedMs] = createSignal(0);
  const [progress, setProgress] = createSignal<ProgressInfo | null>(null);
  const [logs, setLogs] = createSignal<LogEvent[]>([]);
  const [response, setResponse] = createSignal<unknown>(null);
  const [errorMessage, setErrorMessage] = createSignal<string | null>(null);
  const [httpStatus, setHttpStatus] = createSignal<number | null>(null);
  const [showLogs, setShowLogs] = createSignal(false);
  const [showResponse, setShowResponse] = createSignal(true);
  let abort: AbortController | null = null;
  let ticker: ReturnType<typeof setInterval> | null = null;
  let startTs: number | null = null;

  function stopTicker() {
    if (ticker) {
      clearInterval(ticker);
      ticker = null;
    }
  }
  function reset() {
    abort?.abort();
    stopTicker();
    startTs = null;
    setStatus("idle");
    setElapsedMs(0);
    setProgress(null);
    setLogs([]);
    setResponse(null);
    setErrorMessage(null);
    setHttpStatus(null);
  }
  function cancel() {
    abort?.abort();
    stopTicker();
    setStatus("cancelled");
  }
  function addLog(log: LogEvent) {
    setLogs((current) => [...current, log].slice(-1000));
  }
  function handleEvent(event: { data: string }) {
    let payload: { type?: string; [key: string]: unknown };
    try {
      payload = JSON.parse(event.data);
    } catch {
      payload = { type: "log", level: "info", message: event.data };
    }
    switch (payload.type) {
      case "progress":
        setProgress((prev) => ({
          phase: (payload.phase as string) ?? prev?.phase,
          current: (payload.current as number) ?? prev?.current,
          total: (payload.total as number) ?? prev?.total,
          percent: (payload.percent as number) ?? prev?.percent,
          message: (payload.message as string) ?? prev?.message,
        }));
        break;
      case "log":
        addLog({
          level: (payload.level as LogEvent["level"]) ?? "info",
          stage: payload.stage as string | undefined,
          message: (payload.message as string) ?? "",
          timestamp: (payload.timestamp as string) ?? new Date().toISOString(),
        });
        break;
      case "result":
        setResponse(payload.data);
        break;
      case "error":
        setStatus("error");
        setErrorMessage((payload.message as string) ?? "Stream error");
        break;
      case "done":
        setStatus("success");
        break;
      default:
        addLog({
          level: "info",
          message: event.data,
          timestamp: new Date().toISOString(),
        });
    }
  }

  async function start() {
    abort?.abort();
    abort = new AbortController();
    const { signal } = abort;
    startTs = Date.now();
    setElapsedMs(0);
    setStatus("running");
    setProgress(null);
    setLogs([]);
    setResponse(null);
    setErrorMessage(null);
    setHttpStatus(null);
    stopTicker();
    ticker = setInterval(() => {
      if (startTs != null) setElapsedMs(Date.now() - startTs);
    }, 100);

    const url = buildProxyUrl(props.base(), props.endpoint, props.query);
    const headers: Record<string, string> = {};
    if (props.streamSse) headers.Accept = "text/event-stream";
    if (props.body) headers["Content-Type"] = "application/json";
    try {
      const res = await fetch(url, {
        method: props.method ?? "GET",
        signal,
        headers,
        body: props.body ? JSON.stringify(props.body) : undefined,
      });
      setHttpStatus(res.status);
      if (props.streamSse) {
        if (!res.ok || !res.body) {
          const text = await res.text().catch(() => "");
          setStatus("error");
          setErrorMessage(`HTTP ${res.status}: ${text || res.statusText}`);
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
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
            if (data) handleEvent({ data });
          }
        }
        setStatus((current) => (current === "error" || current === "cancelled" ? current : "success"));
      } else {
        const text = await res.text();
        let parsed: unknown = text;
        try {
          parsed = JSON.parse(text);
        } catch {}
        setResponse(parsed);
        setStatus(res.ok ? "success" : "error");
        setErrorMessage(res.ok ? null : `HTTP ${res.status}: ${res.statusText || "request failed"}`);
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        setStatus((current) => (current === "cancelled" ? current : "cancelled"));
      } else {
        setStatus("error");
        setErrorMessage((err as Error).message ?? String(err));
      }
    } finally {
      stopTicker();
      if (startTs != null) setElapsedMs(Date.now() - startTs);
    }
  }

  const percent = () =>
    progress()?.percent ??
    (status() === "running" ? undefined : status() === "success" ? 100 : 0);
  const indeterminate = () => status() === "running" && percent() == null;

  return (
    <div class="rounded-xl border bg-card text-card-foreground shadow-sm">
      <div class="flex flex-col gap-3 border-b p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-base font-semibold leading-none">{props.title}</h3>
              <Show when={status() === "running"} fallback={
                status() === "success" ? <Badge class="gap-1 bg-green-600"><CheckCircle2 class="h-3 w-3" /> Success</Badge> :
                status() === "error" ? <Badge variant="destructive" class="gap-1"><XCircle class="h-3 w-3" /> Error</Badge> :
                status() === "cancelled" ? <Badge variant="outline" class="gap-1"><AlertCircle class="h-3 w-3" /> Cancelled</Badge> :
                <Badge variant="outline">Idle</Badge>
              }>
                <Badge variant="secondary" class="gap-1"><Loader2 class="h-3 w-3 animate-spin" /> Running</Badge>
              </Show>
              <Show when={httpStatus() != null}>
                <Badge variant="outline" class="font-mono text-[10px]">{httpStatus()}</Badge>
              </Show>
            </div>
            <p class="text-sm text-muted-foreground">{props.description}</p>
            <code class="block truncate font-mono text-xs text-muted-foreground">
              {props.method ?? "GET"} {props.endpoint}
            </code>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <Button size="sm" onClick={start} disabled={status() === "running"}>
              <Play class="h-3.5 w-3.5" /> Run
            </Button>
            <Show when={status() === "running"}>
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
        {props.controls}
        {props.children}
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs text-muted-foreground">
            <span class="truncate">
              {progress()?.phase ? <span class="font-medium text-foreground">{progress()!.phase}</span> : "Idle"}
              {progress()?.message && <span class="ml-2">{progress()!.message}</span>}
            </span>
            <span class="font-mono">{formatElapsed(elapsedMs())}</span>
          </div>
          <div class={cn("h-2 w-full overflow-hidden rounded-full bg-primary/20", indeterminate() && "animate-pulse")}>
            <div
              class={cn(
                "h-full rounded-full transition-all",
                status() === "error" ? "bg-red-600" : status() === "success" ? "bg-green-600" : "bg-primary",
              )}
              style={{ width: `${indeterminate() ? 50 : percent() ?? 0}%` }}
            />
          </div>
          <Show when={progress()?.current != null && progress()?.total != null}>
            <p class="font-mono text-[10px] text-muted-foreground">
              {progress()!.current} / {progress()!.total}
            </p>
          </Show>
        </div>
        <Show when={errorMessage()}>
          <div class="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {errorMessage()}
          </div>
        </Show>
      </div>

      <Show when={logs().length > 0}>
        <div class="border-b">
          <button
            type="button"
            onClick={() => setShowLogs((v) => !v)}
            class="flex w-full items-center justify-between px-5 py-2 text-xs font-medium text-muted-foreground hover:bg-muted/40"
          >
            <span>Live logs ({logs().length})</span>
            {showLogs() ? <ChevronUp class="h-3.5 w-3.5" /> : <ChevronDown class="h-3.5 w-3.5" />}
          </button>
          <Show when={showLogs()}>
            <div class="max-h-72 overflow-y-auto px-5 pb-4">
              <div class="max-h-64 space-y-0.5 overflow-y-auto rounded-md border bg-zinc-950 p-3 font-mono text-[11px] leading-snug text-zinc-100">
                <For each={logs()}>
                  {(log) => (
                    <div class="flex gap-2">
                      <span class="shrink-0 text-zinc-500">{formatLogTime(log.timestamp)}</span>
                      {log.stage && <span class="shrink-0 text-cyan-400">[{log.stage}]</span>}
                      <span class={cn(
                        log.level === "error" && "text-red-400",
                        log.level === "warn" && "text-yellow-300",
                        log.level === "success" && "text-green-400",
                        log.level === "debug" && "text-zinc-400",
                        (log.level === "info" || !log.level) && "text-zinc-100",
                      )}>{log.message}</span>
                    </div>
                  )}
                </For>
              </div>
            </div>
          </Show>
        </div>
      </Show>

      <Show when={response() != null}>
        <div>
          <button
            type="button"
            onClick={() => setShowResponse((v) => !v)}
            class="flex w-full items-center justify-between px-5 py-2 text-xs font-medium text-muted-foreground hover:bg-muted/40"
          >
            <span>Response</span>
            {showResponse() ? <ChevronUp class="h-3.5 w-3.5" /> : <ChevronDown class="h-3.5 w-3.5" />}
          </button>
          <Show when={showResponse()}>
            <div class="px-5 pb-5">
              <JsonViewer data={response()} />
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}
