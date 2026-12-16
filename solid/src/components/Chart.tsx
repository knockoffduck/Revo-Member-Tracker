import {
  createMemo,
  createSignal,
  createUniqueId,
  onMount,
  onCleanup,
} from "solid-js";
import { area, curveMonotoneX, line } from "d3-shape";
import type { ChartReading } from "@/lib/fetchData";
import type { TrendSlot } from "@/lib/fetchData";

const SLOT_MINUTES = 15;
const SLOTS_PER_DAY = (24 * 60) / SLOT_MINUTES;

type Point = {
  key: string;
  at: string;
  count: number | null;
  average: number | null;
};

/**
 * Axis stops on round numbers so the grid reads as scale, not decoration.
 * Steps come from 1/2/2.5/4/5/10 x a power of ten; the smallest step that
 * needs no more than five intervals wins, and the axis tops out exactly on
 * the last step (so 160 reads 0/40/80/120/160 rather than 0/55/160).
 */
function buildScale(values: Array<number | null | undefined>) {
  const numbers = values.filter(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value),
  );
  const max = numbers.length ? Math.max(...numbers) : 0;

  if (max <= 0) {
    return { max: 10, ticks: [0, 5, 10] };
  }

  const magnitude = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  const baseSteps = [1, 2, 2.5, 4, 5, 10];
  const candidates = [
    ...baseSteps.map((step) => step * (magnitude / 10)),
    ...baseSteps.map((step) => step * magnitude),
    ...baseSteps.map((step) => step * magnitude * 10),
  ]
    .filter((step) => step > 0 && (max <= 20 ? Number.isInteger(step) : true))
    .sort((a, b) => a - b);

  let step = candidates[candidates.length - 1];
  for (const candidate of candidates) {
    if (Math.ceil(max / candidate) <= 5) {
      step = candidate;
      break;
    }
  }

  const intervals = Math.max(2, Math.ceil(max / step));
  const ticks = Array.from({ length: intervals + 1 }, (_, index) =>
    Number((index * step).toFixed(2)),
  );

  return { max: ticks[ticks.length - 1], ticks };
}

function slotKey(hour: number, minute: number) {
  return `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
}

/**
 * A 96-slot day (15 minute resolution, matching the trend cache). Current
 * readings land in the slot they were taken in; anything the scraper missed
 * stays null so the line only claims what was actually recorded.
 */
function buildTimeline(
  currentData: ChartReading[],
  trendData: TrendSlot[] = [],
): Point[] {
  const currentBySlot = new Map<string, number>();
  for (const record of currentData) {
    const date = new Date(record.created);
    const hour = date.getUTCHours();
    const minute = date.getUTCMinutes() - (date.getUTCMinutes() % SLOT_MINUTES);
    // Later readings win, so a slot shows its freshest sample.
    currentBySlot.set(slotKey(hour, minute), record.count);
  }

  const trendBySlot = new Map<string, number>();
  for (const slot of trendData) {
    trendBySlot.set(slot.time, slot.average);
  }

  const base = new Date(0);

  const timeline: Point[] = [];
  for (let index = 0; index < SLOTS_PER_DAY; index += 1) {
    const hour = Math.floor((index * SLOT_MINUTES) / 60);
    const minute = (index * SLOT_MINUTES) % 60;
    const key = slotKey(hour, minute);

    const at = new Date(base);
    at.setUTCHours(hour, minute, 0, 0);

    timeline.push({
      key,
      at: at.toISOString(),
      count: currentBySlot.get(key) ?? null,
      average: trendBySlot.get(key) ?? null,
    });
  }

  return timeline;
}

const timeFormat = new Intl.DateTimeFormat("en-AU", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "UTC",
});
function formatTimeLabel(value: string) {
  return timeFormat.format(new Date(value));
}

/** Axis labels stay compact: 12am, 6am, 12pm, 6pm. */
function formatHourLabel(value: string) {
  const hour = new Date(value).getUTCHours();
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}${hour < 12 ? "am" : "pm"}`;
}

const currentColor = "hsl(var(--chart-2))";
const averageColor = "hsl(var(--muted-foreground))";
const border = "hsl(var(--border))";
const tickColor = "rgb(102, 102, 102)";
const tickFormat = new Intl.NumberFormat("en-AU");

function ActivityPlot({
  points,
  scale,
  now,
  quiet,
}: {
  points: Point[];
  scale: ReturnType<typeof buildScale>;
  now: number;
  quiet: { x1: string; x2: string } | null;
}) {
  const id = createUniqueId();
  let plot!: HTMLDivElement;
  const [size, setSize] = createSignal<{ width: number; height: number }>();
  // Keep coordinates valid while Solid disposes the marker and tooltip.
  const [cursor, setCursor] = createSignal({ index: 0, y: 0, visible: false });
  function hideCursor() {
    setCursor((c) => (c.visible ? { ...c, visible: false } : c));
  }

  onMount(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height)
        setSize({ width: Math.round(width), height: Math.round(height) });
    });
    observer.observe(plot);
    onCleanup(() => observer.disconnect());
  });

  // Render the initial curves in a scalable viewBox. After layout use exact
  // pixel coordinates for the strokes, dots and pointer hit testing.
  const paths = createMemo(() => {
    const { width, height } = size() ?? { width: 274, height: 180 };
    const coords = points.map((p, i) => ({
      x: 42 + (i * width) / (points.length - 1),
      y: p.count == null ? null : 16 + height * (1 - p.count / scale.max),
      average:
        p.average == null ? null : 16 + height * (1 - p.average / scale.max),
    }));
    type Coord = (typeof coords)[number];
    const actual = (p: Coord) => p.y != null;
    const trend = coords.filter((p) => p.average != null);
    return {
      coords,
      line: line<Coord>()
        .defined(actual)
        .x((p) => p.x)
        .y((p) => p.y!)
        .curve(curveMonotoneX)(coords),
      fill: area<Coord>()
        .defined(actual)
        .x((p) => p.x)
        .y0(height + 16)
        .y1((p) => p.y!)
        .curve(curveMonotoneX)(coords),
      trend: line<Coord>()
        .x((p) => p.x)
        .y((p) => p.average!)
        .curve(curveMonotoneX)(trend),
    };
  });

  const x = (index: number) => (index * 100) / (points.length - 1) + "%";
  const y = (value: number) => (1 - value / scale.max) * 100 + "%";
  const start = quiet ? points.findIndex((p) => p.at === quiet.x1) : -1;
  const end = quiet ? points.findIndex((p) => p.at === quiet.x2) : -1;
  const point = () => points[cursor().index];
  const activeX = () => paths().coords[cursor().index].x - 42;
  const width = () => size()?.width ?? 274;
  const height = () => size()?.height ?? 180;
  const labels = (step: number) =>
    points.map(
      (p, i) =>
        i % step === 0 && (
          <text
            x={x(i)}
            y="100%"
            dy="0.71em"
            transform="translate(0 16)"
            text-anchor="middle"
          >
            {formatHourLabel(p.at)}
          </text>
        ),
    );

  function track(event: PointerEvent & { currentTarget: SVGSVGElement }) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (
      !rect.width ||
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    ) {
      hideCursor();
      return;
    }
    const index = Math.round(
      ((event.clientX - rect.left) / rect.width) * (points.length - 1),
    );
    if (index >= 0 && index < points.length)
      setCursor({ visible: true, index, y: event.clientY - rect.top });
  }

  return (
    <div class="relative h-[230px] w-full text-xs sm:h-[260px]">
      <div ref={plot} class="absolute bottom-[34px] left-[42px] right-4 top-4">
        <svg
          class="block size-full overflow-visible focus-visible:outline-ring"
          role="application"
          aria-label="Member activity by time"
          aria-describedby="revo-chart-summary"
          tabindex={0}
          onPointerMove={track}
          onPointerDown={track}
          onPointerLeave={(e) => {
            if (e.pointerType !== "touch") hideCursor();
          }}
          onPointerCancel={hideCursor}
          onBlur={hideCursor}
          onFocus={(e) => {
            if (e.target.matches(":focus-visible"))
              setCursor({ visible: true, index: 0, y: height() / 2 });
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") hideCursor();
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const index =
              (cursor().visible ? cursor().index : 0) +
              (event.key === "ArrowRight" ? 1 : -1);
            setCursor({
              visible: true,
              index: Math.max(0, Math.min(points.length - 1, index)),
              y: height() / 2,
            });
          }}
        >
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color={currentColor} stop-opacity={0.55} />
              <stop
                offset="60%"
                stop-color={currentColor}
                stop-opacity={0.22}
              />
              <stop
                offset="100%"
                stop-color={currentColor}
                stop-opacity={0.04}
              />
            </linearGradient>
          </defs>
          {scale.ticks.map((t) => (
            <g>
              <line
                x2="100%"
                y1={y(t)}
                y2={y(t)}
                stroke={border}
                stroke-opacity={0.4}
                stroke-dasharray="2 6"
              />
              <text
                x="-14"
                y={y(t)}
                dy="0.355em"
                fill={tickColor}
                text-anchor="end"
              >
                {tickFormat.format(t)}
              </text>
            </g>
          ))}
          <g fill={tickColor} class="sm:hidden">
            {labels(16)}
          </g>
          <g fill={tickColor} class="hidden sm:block">
            {labels(12)}
          </g>
          {start >= 0 && end > start && (
            <rect
              x={x(start)}
              width={x(end - start)}
              height="100%"
              fill={currentColor}
              fill-opacity={0.14}
            />
          )}
          <svg
            width="100%"
            height="100%"
            viewBox={`42 16 ${width()} ${height()}`}
            preserveAspectRatio="none"
            overflow="visible"
          >
            {paths().fill && (
              <path d={paths().fill!} fill={`url(#${id})`} fill-opacity={0.6} />
            )}
            {paths().line && (
              <path
                d={paths().line!}
                fill="none"
                stroke={currentColor}
                stroke-width={2.5}
                stroke-linecap="round"
                stroke-linejoin="round"
                vector-effect={size() ? undefined : "non-scaling-stroke"}
                data-activity-curve=""
              />
            )}
            {now >= 0 && (
              <line
                x1={paths().coords[now].x}
                x2={paths().coords[now].x}
                y1={height() + 16}
                y2={16}
                stroke={border}
                stroke-dasharray="3 5"
                stroke-opacity={0.6}
              />
            )}
            {paths().trend && (
              <path
                d={paths().trend!}
                stroke={averageColor}
                stroke-opacity={0.7}
                stroke-width={1.75}
                fill="none"
                stroke-dasharray="3 5"
                vector-effect={size() ? undefined : "non-scaling-stroke"}
              />
            )}
          </svg>
          {now >= 0 && (
            <circle
              cx={x(now)}
              cy={y(points[now].count!)}
              r="4"
              fill={currentColor}
              stroke="hsl(var(--background))"
              stroke-width="2"
            />
          )}
          {cursor().visible && (
            <g pointer-events="none">
              <line
                x1={activeX()}
                x2={activeX()}
                y2="100%"
                stroke={border}
                stroke-dasharray="3 4"
              />
              {point().average != null && (
                <circle
                  cx={activeX()}
                  cy={y(point().average!)}
                  r="3"
                  fill={averageColor}
                />
              )}
              {point().count != null && (
                <circle
                  cx={activeX()}
                  cy={y(point().count!)}
                  r="4"
                  fill={currentColor}
                  stroke="hsl(var(--background))"
                  stroke-width="2"
                />
              )}
            </g>
          )}
        </svg>
        {cursor().visible &&
          (point().average != null || point().count != null) && (
            <div
              role="status"
              class="pointer-events-none absolute z-10 grid min-w-[8rem] gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl"
              style={{
                left:
                  (activeX() + 138 <= width()
                    ? activeX() + 10
                    : Math.max(0, activeX() - 138)) + "px",
                top:
                  (cursor().y + 86 <= height()
                    ? cursor().y + 10
                    : Math.max(0, cursor().y - 86)) + "px",
              }}
            >
              <div class="font-medium">{formatTimeLabel(point().at)}</div>
              {(["average", "count"] as const).map(
                (key) =>
                  point()[key] != null && (
                    <div class="flex items-stretch gap-2">
                      <span
                        class="w-1 rounded-[2px]"
                        style={{
                          background:
                            key === "count" ? currentColor : averageColor,
                        }}
                      />
                      <span class="flex-1 text-muted-foreground">
                        {key === "count" ? "Current" : "Average"}
                      </span>
                      <span class="font-mono font-medium tabular-nums">
                        {point()[key]!.toLocaleString()}
                      </span>
                    </div>
                  ),
              )}
            </div>
          )}
      </div>
    </div>
  );
}

type ChartProps = {
  data: ChartReading[];
  trendData?: TrendSlot[];
  description?: string;
  emptyMessage?: string;
  live?: boolean;
  /** Typical quietest hour ("HH:MM" start/end), shaded on the chart. */
  quietWindow?: { start: string; end: string } | null;
};

export default function Chart({
  data,
  trendData = [],
  description = "Today's activity vs Average",
  emptyMessage = "No activity data available for this day.",
  live = true,
  quietWindow = null,
}: ChartProps) {
  const chartData = buildTimeline(data, trendData);

  const lastRecordedIndex = (() => {
    for (let index = chartData.length - 1; index >= 0; index -= 1) {
      if (typeof chartData[index].count === "number") return index;
    }
    return -1;
  })();

  const lastRecorded =
    lastRecordedIndex >= 0 ? chartData[lastRecordedIndex] : null;
  // Today's line stops mid-day; a finished day runs to 11:30pm. Only a live day
  // gets a "now" marker, so a past day never claims to be current.
  const isInProgress =
    live && lastRecordedIndex >= 0 && lastRecordedIndex < chartData.length - 1;

  const scale = buildScale(
    chartData.flatMap(({ count, average }) => [count, average]),
  );

  const hasCurrentData = data.length > 0;
  // A future typical day has no readings yet, but the trend curve alone is
  // still worth drawing: dashed average only, nothing claimed as actual.
  const hasAnyData = hasCurrentData || trendData.length > 0;

  const quietArea = (() => {
    if (!quietWindow) return null;
    const startPoint = chartData.find(
      (point) => point.key === quietWindow.start,
    );
    const endPoint =
      chartData.find((point) => point.key === quietWindow.end) ??
      chartData[chartData.length - 1];
    if (!startPoint || !endPoint || startPoint.at === endPoint.at) return null;
    return { x1: startPoint.at, x2: endPoint.at };
  })();

  const hasGaps = (() => {
    if (lastRecordedIndex < 0) return false;
    const firstIndex = chartData.findIndex((point) => point.count != null);
    if (firstIndex < 0) return false;
    return chartData
      .slice(firstIndex, lastRecordedIndex + 1)
      .some((point) => point.count == null);
  })();
  // Screen-reader summary of the same series the chart draws.
  const chartSummary = (() => {
    const recorded = chartData.filter(
      (point) => typeof point.count === "number",
    );
    if (recorded.length === 0) {
      return trendData.length > 0
        ? `${description}. No readings recorded for this day yet. The dashed line is the typical average for this weekday.`
        : "No readings recorded for this day.";
    }

    const counts = recorded.map((point) => point.count as number);
    const peak = Math.max(...counts);
    const first = formatTimeLabel(recorded[0].at);
    const last = formatTimeLabel(recorded[recorded.length - 1].at);

    return `${description}. ${recorded.length} readings from ${first} to ${last}. Peak ${peak} members. The dashed line is the typical average for this weekday.`;
  })();

  return (
    <>
      {hasAnyData ? (
        <>
          {/* The chart is an SVG with no text, so the same numbers are
                offered as a summary plus a table for screen readers. */}
          <figure class="sr-only">
            <figcaption id="revo-chart-summary">{chartSummary}</figcaption>
            <table>
              <caption>Member count by time of day</caption>
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Members recorded</th>
                  <th scope="col">Typical average</th>
                </tr>
              </thead>
              <tbody>
                {chartData
                  .filter((point) => point.count != null)
                  .map((point) => (
                    <tr>
                      <th scope="row">{formatTimeLabel(point.at)}</th>
                      <td>{point.count}</td>
                      <td>
                        {point.average == null
                          ? "no average"
                          : Math.round(point.average)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </figure>

          <ActivityPlot
            points={chartData}
            scale={scale}
            quiet={quietArea}
            now={isInProgress ? lastRecordedIndex : -1}
          />

          <div class="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-muted-foreground">
            <span class="flex items-center gap-2">
              <span
                aria-hidden="true"
                class="h-2.5 w-2.5 rounded-[3px]"
                style={{ "background-color": "hsl(var(--chart-2))" }}
              />
              Current
            </span>
            <span class="flex items-center gap-2">
              <span
                aria-hidden="true"
                class="h-0 w-4 border-t-[1.5px] border-dashed border-muted-foreground/70"
              />
              Average
            </span>
            {isInProgress && lastRecorded ? (
              <span class="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  class="h-3 w-0 border-l border-dashed border-border"
                />
                Now
              </span>
            ) : null}
            {quietArea ? (
              <span class="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  class="h-2.5 w-2.5 rounded-[3px] bg-emerald-500/40"
                />
                Usually quietest
              </span>
            ) : null}
          </div>

          {hasGaps ? (
            <p class="mt-1 text-center text-xs text-muted-foreground">
              Gaps in today&apos;s line mean no reading was recorded then.
            </p>
          ) : null}
          {!hasCurrentData && trendData.length > 0 ? (
            <p class="mt-1 text-center text-xs text-muted-foreground">
              No readings for this day yet. The dashed line is typical for this
              weekday.
            </p>
          ) : null}
        </>
      ) : (
        <div class="flex h-[230px] items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 px-6 text-center sm:h-[260px]">
          <p class="max-w-sm text-sm text-muted-foreground">{emptyMessage}</p>
        </div>
      )}
    </>
  );
}
