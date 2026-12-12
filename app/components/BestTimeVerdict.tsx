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
  racks,
  area,
  children,
}: {
  verdict: Verdict;
  percentage: number | null;
  liveCount: number | null;
  racks: number;
  area: number;
  children?: React.ReactNode;
}) {
  const crowd = percentage != null ? getCrowdLevelMeta(percentage) : null;

  const windows = [
    {
      label: "Usually quietest",
      period: verdict.quietWindow,
      Icon: TrendingDown,
    },
    { label: "Typical peak", period: verdict.peakWindow, Icon: TrendingUp },
  ];

  return (
    <section
      aria-label="Crowd summary"
      className="relative rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="absolute right-2 top-2">{children}</div>
      <div className="grid gap-4">
        {percentage != null && crowd && (
          <div
            className={cn(
              "relative mx-auto w-full max-w-56",
              crowd.textClasses,
            )}
          >
            <svg viewBox="0 0 300 245" aria-hidden="true">
              {Array.from({ length: 100 }, (_, i) => (
                <path
                  key={i}
                  transform={`rotate(${-125 + (250 * i) / 99} 150 150)`}
                  d={`M150 14v${i % 5 ? 20 : 27}`}
                  stroke={
                    i < Math.round(percentage)
                      ? "currentColor"
                      : "hsl(var(--secondary))"
                  }
                  strokeWidth="3.5"
                />
              ))}
              <path
                d="M67 208 A101 101 0 1 1 233 208"
                fill="none"
                stroke="hsl(var(--secondary))"
              />
              <text x="22" y="244" fill="currentColor">
                0
              </text>
              <text x="247" y="244" fill="currentColor">
                100
              </text>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pt-10 font-bold">
              <strong
                className="text-5xl tracking-tight text-foreground"
                style={{ fontFamily: "Space,sans-serif" }}
              >
                {Math.round(percentage)}%
              </strong>
              {crowd.label}
            </div>
          </div>
        )}
        {liveCount != null && (
          <dl className="grid grid-cols-2 gap-3 border-y py-4 text-sm">
            {[
              ["Members", liveCount],
              ["Squat racks", racks || "—"],
              ["Members / rack", racks ? (liveCount / racks).toFixed(1) : "—"],
              [
                "Floor space",
                area ? area.toLocaleString("en-AU") + " m²" : "—",
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-lg font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className={percentage == null ? "pr-8" : ""}>
          <h2 className="text-xl font-semibold">{verdict.headline}</h2>
          {verdict.detail && (
            <p className="mt-2 text-sm text-muted-foreground">
              {verdict.detail}
            </p>
          )}
        </div>
        {(verdict.quietWindow || verdict.peakWindow) && (
          <dl className="grid gap-4 border-t pt-4 min-[360px]:grid-cols-2">
            {windows.map(
              ({ label, period, Icon }) =>
                period && (
                  <div key={label}>
                    <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {label}
                    </dt>
                    <dd className="mt-1 text-sm font-semibold tabular-nums sm:text-lg">
                      {formatWindowRange(period)}
                      <span className="mt-1 block text-xs sm:text-sm font-normal text-muted-foreground">
                        About {period.average}{" "}
                        {period.average === 1 ? "member" : "members"}
                      </span>
                    </dd>
                  </div>
                ),
            )}
          </dl>
        )}
      </div>
    </section>
  );
}
