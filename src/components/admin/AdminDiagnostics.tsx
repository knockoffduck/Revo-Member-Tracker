import { createSignal, For, onMount } from "solid-js";
import { Input, Label } from "../ui";
import { ApiCallCard } from "./ApiCallCard";
import { ScriptRunnerCard, type ScriptDef } from "./ScriptRunnerCard";
import { BaseUrlSelector } from "./BaseUrlSelector";
import { baseUrl, initBaseUrl } from "./base";

const SCRIPTS: ScriptDef[] = [
  {
    title: "Stat Audit (dropout repair)",
    description:
      "Detects suspicious zero-occupancy readings and repairs them via interpolation or trend-based estimation.",
    endpoint: "/admin/scripts/audit",
    confirmRequired: true,
    options: [
      { key: "apply", label: "Apply repairs (otherwise dry-run)", type: "boolean", default: false },
      { key: "gym", label: "Gym filter", type: "string", placeholder: 'e.g. "Cannington"' },
      { key: "from", label: "From date", type: "string", placeholder: "YYYY-MM-DD" },
      { key: "to", label: "To date", type: "string", placeholder: "YYYY-MM-DD" },
      { key: "minScore", label: "Min score", type: "number", default: 30 },
      { key: "confidence", label: "Confidence (high|medium|all)", type: "string", default: "high" },
      { key: "verbose", label: "Verbose", type: "boolean", default: false },
    ],
  },
];

export default function AdminDiagnostics() {
  onMount(initBaseUrl);
  const [lookback, setLookback] = createSignal(90);
  const [gymId, setGymId] = createSignal("");

  return (
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Diagnostics</h1>
        <p class="text-sm text-muted-foreground">
          Execute API endpoints against the Revo Tracker backend and watch progress in real time.
        </p>
      </div>

      <BaseUrlSelector />

      <section class="rounded-xl border bg-card p-6">
        <div class="mb-4">
          <h2 class="font-semibold leading-none tracking-tight">Health &amp; Live Data</h2>
          <p class="mt-1 text-sm text-muted-foreground">Quick checks against the running backend.</p>
        </div>
        <div class="grid grid-cols-1 gap-4">
          <ApiCallCard title="Health Check" description="Quick liveness check — returns 'API Home'." endpoint="/" base={baseUrl} />
          <ApiCallCard title="API performance" description="Request counts, latency, database timings and replay cache activity since startup." endpoint="/admin/performance" base={baseUrl} />
          <ApiCallCard title="Latest Stats Snapshot" description="Returns the most recent snapshot for all gyms, ordered by percentage desc. Streams progress via SSE." endpoint="/admin/gyms/stats/latest-stream" base={baseUrl} streamSse />
        </div>
      </section>

      <section class="rounded-xl border bg-card p-6">
        <div class="mb-4">
          <h2 class="font-semibold leading-none tracking-tight">Scraping &amp; Updates</h2>
          <p class="mt-1 text-sm text-muted-foreground">
            These endpoints hit the Revo portal through the proxy and write to the database. Real-time phase + log streaming is enabled.
          </p>
        </div>
        <div class="grid grid-cols-1 gap-4">
          <ApiCallCard title="Update Gym Metadata" description="Fetches current counts, enriches with squat rack data, upserts gym metadata." endpoint="/admin/gyms/update-stream" base={baseUrl} streamSse />
          <ApiCallCard title="Full Stats Update (scrape + insert)" description="Full scrape: fetches counts, upserts metadata, inserts one snapshot row per gym (including 0-count for missing gyms). Writes to logs/updated_stats.json." endpoint="/admin/gyms/stats/update-stream" base={baseUrl} streamSse />
        </div>
      </section>

      <section class="rounded-xl border bg-card p-6">
        <div class="mb-4">
          <h2 class="font-semibold leading-none tracking-tight">Trends</h2>
          <p class="mt-1 text-sm text-muted-foreground">
            Trend generation runs in the background. The generate-stream endpoint streams per-gym progress.
          </p>
        </div>
        <div class="grid grid-cols-1 gap-4">
          <ApiCallCard
            title="Generate Trends (background)"
            description="Runs the trend agent to pre-compute popular-times data. Streams progress per gym."
            endpoint={`/admin/gyms/trends/generate-stream?lookback=${lookback()}`}
            method="POST"
            body={{ lookback: lookback() }}
            base={baseUrl}
            streamSse
            controls={
              <div class="flex max-w-xs items-center gap-2">
                <Label for="lookback" class="whitespace-nowrap text-xs">Lookback (days)</Label>
                <Input
                  id="lookback"
                  type="number"
                  min={1}
                  max={365}
                  value={lookback()}
                  onInput={(e) => setLookback(Math.min(365, Math.max(1, Number(e.currentTarget.value) || 90)))}
                  class="h-8 font-mono text-xs"
                />
              </div>
            }
          />
          <ApiCallCard title="All Gym Trends (cached)" description="Returns cached trend data for all gyms as a { gymId: [...] } map." endpoint="/gyms/trends" base={baseUrl} />
          <ApiCallCard
            title="Single Gym Trends (cached)"
            description="Returns cached trend data for a specific gymId (7 day objects, 96 slots each)."
            endpoint={`/gyms/trends/${gymId() ? encodeURIComponent(gymId()) : "{gymId}"}`}
            base={baseUrl}
            controls={
              <div class="flex max-w-md items-center gap-2">
                <Label for="trend-gymid" class="whitespace-nowrap text-xs">gymId</Label>
                <Input
                  id="trend-gymid"
                  value={gymId()}
                  onInput={(e) => setGymId(e.currentTarget.value)}
                  placeholder="e.g. 18830991 (24-bit hash)"
                  class="h-8 font-mono text-xs"
                />
              </div>
            }
          />
        </div>
      </section>

      <section class="rounded-xl border bg-card p-6">
        <div class="mb-4">
          <h2 class="font-semibold leading-none tracking-tight">Maintenance Scripts</h2>
          <p class="mt-1 text-sm text-muted-foreground">
            Run CLI scripts via the API. Output is streamed live and the final JSON result (if any) is shown.
          </p>
        </div>
        <div class="grid grid-cols-1 gap-4">
          <For each={SCRIPTS}>{(script) => <ScriptRunnerCard script={script} base={baseUrl} />}</For>
        </div>
      </section>
    </div>
  );
}
