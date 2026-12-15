import { AlertTriangle } from "lucide-solid";
import type { DataFreshness } from "@/lib/fetchData";

/** "42 minutes ago", "3 hours ago", "yesterday" — used by the banner and cards. */
export function formatFreshnessAge(ageMinutes: number): string {
  if (ageMinutes < 1) return "just now";
  if (ageMinutes < 60) {
    return `${ageMinutes} minute${ageMinutes === 1 ? "" : "s"} ago`;
  }
  const hours = Math.floor(ageMinutes / 60);
  if (hours < 24) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

/**
 * Shown when the newest reading is older than STALE_AFTER_MINUTES. Without it
 * the site keeps saying "live" through an outage, which is how a 38-hour gap
 * went unnoticed.
 *
 * `freshness.upstream` says whether Revo's own counter answered on the last
 * 30-minute check, so the notice can name the actual cause instead of blaming
 * "the data" in general.
 */
import { Show } from "solid-js";
export default function StaleDataBanner(props: {
  freshness: DataFreshness;
  className?: string;
}) {
  return (
    <Show keyed when={props.freshness.stale && props.freshness.ageMinutes + 1}>
      {(_age) => (
        <Banner freshness={props.freshness} className={props.className} />
      )}
    </Show>
  );
}
function Banner({
  freshness,
  className = "",
}: {
  freshness: DataFreshness;
  className?: string;
}) {
  if (!freshness.stale) return null;

  const upstreamDown = freshness.upstream?.reachable === false;
  const age = formatFreshnessAge(freshness.ageMinutes);

  return (
    <div class={className}>
      <div
        role="status"
        class="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-left"
      >
        <AlertTriangle
          class="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-400"
          aria-hidden="true"
        />
        <div class="space-y-1">
          <p class="text-sm font-semibold text-amber-900 dark:text-amber-200">
            {upstreamDown
              ? "Revo's official counter is down"
              : "Live counts are paused"}
          </p>
          <p class="text-sm leading-relaxed text-amber-900/90 dark:text-amber-200/80">
            {upstreamDown
              ? `Revo's member counter portal stopped answering, so no new readings are arriving. The numbers below are from ${age} — the last ones it sent us — and not the crowd right now. We check again every 30 minutes and switch back to live counts automatically as soon as it recovers.`
              : `The last reading arrived ${age}, so the numbers below are the most recent we have rather than the crowd right now. We retry every minute and switch back to live counts automatically when readings resume.`}
          </p>
        </div>
      </div>
    </div>
  );
}
