import { TrendingDown, TrendingUp } from "lucide-react";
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
  children,
}: {
  verdict: Verdict;
  percentage: number | null;
  liveCount: number | null;
  children?: React.ReactNode;
}) {
  const crowd = percentage != null ? getCrowdLevelMeta(percentage) : null;

  const windows = [
    { label: "Usually quietest", period: verdict.quietWindow, Icon: TrendingDown },
    { label: "Typical peak", period: verdict.peakWindow, Icon: TrendingUp },
  ];

  return (
    <section aria-label="Crowd summary" className="relative rounded-xl border bg-muted/30 p-5 sm:p-6">
      <div className="absolute right-2 top-2">{children}</div>
      <div className="grid items-center gap-5 lg:grid-cols-2">
        <div className="pr-8 lg:pr-0">
          <h2 className="text-xl font-semibold">{verdict.headline}</h2>
          {liveCount != null && (
            <p className="mt-2 flex flex-wrap items-baseline gap-x-3 tabular-nums">
              <span className="text-4xl font-semibold tracking-tight">{liveCount.toLocaleString("en-AU")}</span>
              <span className="-ml-1 text-muted-foreground">{liveCount === 1 ? "member" : "members"}</span>
              {crowd && percentage != null && (
                <span className={cn("text-base font-semibold", crowd.textClasses)}>{Math.round(percentage)}% full</span>
              )}
            </p>
          )}
          {verdict.detail && <p className="mt-2 text-sm text-muted-foreground">{verdict.detail}</p>}
        </div>
        {(verdict.quietWindow || verdict.peakWindow) && (
          <dl className="grid gap-4 border-t pt-4 min-[360px]:grid-cols-2 lg:border-l lg:border-t-0 lg:pl-6 lg:pr-6 lg:pt-0">
            {windows.map(({ label, period, Icon }) => period && (
              <div key={label}>
                <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Icon className="h-4 w-4" aria-hidden="true" />{label}
                </dt>
                <dd className="mt-1 text-sm font-semibold tabular-nums sm:text-lg">
                  {formatWindowRange(period)}
                  <span className="mt-1 block text-xs sm:text-sm font-normal text-muted-foreground">
                    About {period.average} {period.average === 1 ? "member" : "members"}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
