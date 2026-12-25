import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./Card";
import { cn } from "@/lib/utils";
import { getCrowdLevelMeta } from "./CrowdLevelBadge";
import {
  dayBlocks,
  findTypicalWindow,
  formatWindowRange,
  type DayBlock,
} from "./best-time";
import type { GymTrend } from "@/lib/fetchData";

export type WeekDayOutlook = {
  /** Top to bottom order: today first, then the next six days. */
  dayLabel: string;
  dateLabel: string;
  /** YYYY-MM-DD in the gym timezone. */
  date: string;
  isToday: boolean;
  quietestLabel: string | null;
  peakLabel: string | null;
  blocks: DayBlock[];
};

function blockShade(pct: number | null): string {
  if (pct == null) return "bg-muted/40";
  const { label } = getCrowdLevelMeta(pct);
  if (label === "Quiet") return "bg-emerald-500/25";
  if (label === "Moderate") return "bg-amber-500/25";
  return "bg-red-500/25";
}

export function buildWeekOutlook(args: {
  trends: GymTrend[];
  capacity: number;
  /** Upcoming date string for each weekday row, today first. */
  upcoming: Array<{
    dow: number;
    date: string;
    dayLabel: string;
    dateLabel: string;
  }>;
  todayDate: string;
}): WeekDayOutlook[] {
  return args.upcoming.map((day) => {
    const slots =
      args.trends.find((trend) => trend.dayOfWeek === day.dow)?.slots ?? [];
    const quietest = findTypicalWindow(slots, "quietest");
    const peak = findTypicalWindow(slots, "busiest");
    return {
      dayLabel: day.dayLabel,
      dateLabel: day.dateLabel,
      date: day.date,
      isToday: day.date === args.todayDate,
      quietestLabel: quietest ? formatWindowRange(quietest) : null,
      peakLabel: peak ? formatWindowRange(peak) : null,
      blocks: dayBlocks(slots, args.capacity),
    };
  });
}

/**
 * Seven-day planner: a heat strip per day (5am to 11pm in six blocks)
 * plus the quietest and peak windows in words. Each row selects a day. Falls back to a plain "not enough history" note.
 */
export default function WeekPlanner(props: {
  selectedDate: string;
  selectDate: (date: string) => void;
  outlook: WeekDayOutlook[];
}) {
  const hasAnyHistory = () => props.outlook.some((day) => day.quietestLabel != null);

  return (
    <Card class="w-full">
      <WeekPlannerHeader />
      <CardContent class="pt-0">
        {!hasAnyHistory() ? (
          <p class="text-sm text-muted-foreground">
            Not enough history yet to map a typical week for this gym.
          </p>
        ) : (
          <>
            <div class="hidden grid-cols-[3.25rem_repeat(6,1fr)] gap-1 text-[11px] text-muted-foreground sm:grid">
              <span aria-hidden="true" />
              {props.outlook[0]?.blocks.map((block) => (
                <span class="text-center">{block.label}</span>
              ))}
            </div>
            <ul class="mt-2 space-y-1.5">
              {props.outlook.map((day) => (
                <li>
                  <button
                    type="button"
                    onClick={() => props.selectDate(day.date)}
                    aria-current={
                      day.date === props.selectedDate ? "date" : undefined
                    }
                    class={cn(
                      "grid w-full text-left grid-cols-1 gap-1.5 rounded-lg border px-3 py-2.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[3.25rem_repeat(6,1fr)_10rem] sm:items-center",
                      day.date === props.selectedDate
                        ? "border-primary/40 bg-primary/5"
                        : "border-transparent",
                    )}
                  >
                    <span class="text-sm font-medium">
                      {day.isToday ? "Today" : day.dayLabel}
                      <span class="block text-xs font-normal text-muted-foreground">
                        {day.dateLabel}
                      </span>
                    </span>
                    <span
                      class="grid grid-cols-6 gap-1 sm:contents"
                      aria-hidden="true"
                    >
                      {day.blocks.map((block) => (
                        <span
                          title={`${block.label}: ${block.pct == null ? "no history" : `typically ${block.pct}% full`}`}
                          class={cn(
                            "h-6 rounded sm:h-7",
                            blockShade(block.pct),
                          )}
                        />
                      ))}
                    </span>
                    <span class="text-xs leading-relaxed text-muted-foreground sm:text-right">
                      {day.quietestLabel ? (
                        <>
                          Quietest{" "}
                          <span class="font-medium text-foreground">
                            {day.quietestLabel}
                          </span>
                          {day.peakLabel ? (
                            <>
                              {" · Peak "}
                              <span class="font-medium text-foreground">
                                {day.peakLabel}
                              </span>
                            </>
                          ) : null}
                        </>
                      ) : (
                        "No typical pattern yet"
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p class="mt-3 text-xs text-muted-foreground">
              Based on the usual pattern for each weekday. Today&apos;s actual
              readings are on the chart above.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function WeekPlannerHeader() {
  return (
    <CardHeader class="pb-3">
      <CardTitle class="text-lg">This week, hour by hour</CardTitle>
      <CardDescription>
        Typical pattern by weekday. Darker red means usually busier. Tap a day
        to see it.
      </CardDescription>
    </CardHeader>
  );
}
