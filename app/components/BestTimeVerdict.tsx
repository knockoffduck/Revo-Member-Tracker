import { Clock, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { getCrowdLevelMeta } from "./CrowdLevelBadge";
import type { BestTimeVerdict as Verdict } from "./best-time";
import { formatWindowRange } from "./best-time";

/**
 * The answer-first block at the top of a gym page: verdict, then the
 * typical quiet and peak windows behind it. Rendered on the server so the
 * recommendation is the first readable thing, not a chart to decode.
 */
export default function BestTimeVerdict({
  verdict,
  percentage,
  liveCount,
  stale,
  children,
}: {
  verdict: Verdict;
  percentage: number | null;
  liveCount: number | null;
  stale: boolean;
  children?: React.ReactNode;
}) {
  const crowd = percentage != null ? getCrowdLevelMeta(percentage) : null;

  return (
    <section
      aria-label="Best time verdict"
      className="rounded-xl border border-border bg-card px-4 py-4 sm:px-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className={cn(
              "text-xl font-semibold leading-snug sm:text-2xl",
              crowd ? crowd.textClasses : "text-foreground",
            )}
          >
            {verdict.headline}
          </p>
          {crowd && liveCount != null ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {liveCount.toLocaleString("en-AU")} member{liveCount === 1 ? "" : "s"}{" "}
              {stale ? "at the last update" : "right now"} · {crowd.label} ({percentage}%)
            </p>
          ) : null}
        </div>
        {children}
      </div>

      {verdict.detail ? (
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {verdict.detail}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {verdict.quietWindow ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <TrendingDown className="h-4 w-4" aria-hidden="true" />
            Usually quietest {formatWindowRange(verdict.quietWindow)}
          </span>
        ) : null}
        {verdict.peakWindow ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/10 px-3 py-1.5 text-sm font-medium text-red-700 dark:text-red-400">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            Typical peak {formatWindowRange(verdict.peakWindow)}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-sm text-muted-foreground">
          <Clock className="h-4 w-4" aria-hidden="true" />
          Typical for this weekday, not a forecast
        </span>
      </div>
    </section>
  );
}
