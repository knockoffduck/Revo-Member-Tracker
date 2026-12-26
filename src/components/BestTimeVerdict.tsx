import { createMemo } from "solid-js";
import { TrendingDown, TrendingUp } from "lucide-solid";
import { getCrowdLevelMeta } from "./crowd-level";
import type { BestTimeVerdict as Verdict } from "./best-time";
import { formatWindowRange } from "./best-time";

function gaugeTicks(percentage: number) {
  const cutoff = Math.max(0, Math.min(100, Math.round(percentage)));
  const filled: string[] = [];
  const rest: string[] = [];
  for (let i = 0; i < 100; i++) {
    const angle = ((-125 + (250 * i) / 99) * Math.PI) / 180;
    const outer = i % 5 ? 34 : 41;
    const startX = 150 - (14 - 150) * Math.sin(angle);
    const startY = 150 + (14 - 150) * Math.cos(angle);
    const endX = 150 - (outer - 150) * Math.sin(angle);
    const endY = 150 + (outer - 150) * Math.cos(angle);
    (i < cutoff ? filled : rest).push(
      `M${startX.toFixed(2)} ${startY.toFixed(2)}L${endX.toFixed(2)} ${endY.toFixed(2)}`,
    );
  }
  return { filled: filled.join(""), rest: rest.join("") };
}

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
  children?: import("solid-js").JSX.Element;
}) {
  const crowd = percentage != null ? getCrowdLevelMeta(percentage) : null;
  const ticks = createMemo(() =>
    percentage == null ? null : gaugeTicks(percentage),
  );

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
      class="relative rounded-xl border bg-card p-5 sm:p-6"
    >
      <div class="absolute right-2 top-2">{children}</div>
      <div class="grid gap-4">
        {crowd && (
          <div
            class={`relative mx-auto w-full max-w-56 ${crowd.textClasses}`}
          >
            <svg viewBox="0 0 300 245" aria-hidden="true">
              <path
                d={ticks()?.filled ?? ""}
                fill="none"
                stroke="currentColor"
                stroke-width="3.5"
              />
              <path
                d={ticks()?.rest ?? ""}
                fill="none"
                stroke="hsl(var(--secondary))"
                stroke-width="3.5"
              />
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
            <div class="absolute inset-0 flex flex-col items-center justify-center pt-10 font-bold">
              <strong
                class="text-5xl tracking-tight text-foreground"
                style={{ "font-family": "Space,sans-serif" }}
              >
                {Math.round(percentage!)}%
              </strong>
              {crowd.label}
            </div>
          </div>
        )}
        {liveCount != null && (
          <dl class="grid grid-cols-2 gap-3 border-y py-4 text-sm">
            {[
              ["Members", liveCount],
              ["Squat racks", racks || "—"],
              ["Members / rack", racks ? (liveCount / racks).toFixed(1) : "—"],
              [
                "Floor space",
                area ? area.toLocaleString("en-AU") + " m²" : "—",
              ],
            ].map(([label, value]) => (
              <div>
                <dt class="text-muted-foreground">{label}</dt>
                <dd class="text-lg font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div class={percentage == null ? "pr-8" : ""}>
          <h2 class="text-xl font-semibold">{verdict.headline}</h2>
          {verdict.detail && (
            <p class="mt-2 text-sm text-muted-foreground">{verdict.detail}</p>
          )}
        </div>
        {(verdict.quietWindow || verdict.peakWindow) && (
          <dl class="grid gap-4 border-t pt-4 min-[360px]:grid-cols-2">
            {windows.map(
              ({ label, period, Icon }) =>
                period && (
                  <div>
                    <dt class="flex items-center gap-2 text-sm text-muted-foreground">
                      <Icon class="h-4 w-4" aria-hidden="true" />
                      {label}
                    </dt>
                    <dd class="mt-1 text-sm font-semibold tabular-nums sm:text-lg">
                      {formatWindowRange(period)}
                      <span class="mt-1 block text-xs sm:text-sm font-normal text-muted-foreground">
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
