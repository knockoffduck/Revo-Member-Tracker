"use client";

import { loadHistory } from "./gym-history";
import { useGymDay } from "./GymDay";
import dayjs from "dayjs";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type GymDaySwitcherProps = {
  gymName: string;
  todayDate: string;
  timezone: string;
};

export default function GymDaySwitcher({
  gymName,
  todayDate,
  timezone,
}: GymDaySwitcherProps) {
  const { selectedDate, selectDate } = useGymDay();
  const selectedDay = dayjs(`${selectedDate}T00:00:00`);
  const previousDate = selectedDay.subtract(1, "day").format("YYYY-MM-DD");
  const nextDate = selectedDay.add(1, "day").format("YYYY-MM-DD");
  const isToday = selectedDate === todayDate;
  // Future days show the typical weekday curve, up to a week ahead.
  const maxPlannableDate = dayjs(`${todayDate}T00:00:00`).add(7, "day").format("YYYY-MM-DD");
  const nextDisabled = selectedDate >= maxPlannableDate;
  const city = timezone.split("/").pop()?.replaceAll("_", " ");

  function warm(date: string) {
    if (date < todayDate) void loadHistory(gymName, date).catch(() => {});
  }

  const arrowClass = cn(
    buttonVariants({ variant: "outline", size: "sm" }),
    "h-11 w-11 shrink-0 rounded-lg border-border/70 bg-background p-0",
  );

  return (
    <div className="flex items-center justify-between gap-2 md:gap-4">
      <button
        type="button"
        onPointerDown={() => warm(previousDate)}
        onFocus={event => { if (event.target.matches(":focus-visible")) warm(previousDate); }}
        onClick={() => selectDate(previousDate)}
        className={arrowClass}
        aria-label={`View ${selectedDay.subtract(1, "day").format("D MMMM YYYY")}`}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>

      <div className="min-w-0 text-center">
        <p className="text-sm font-semibold text-foreground">
          {isToday ? "Today" : selectedDay.format("ddd, D MMM YYYY")}
        </p>
        <p className="text-xs text-muted-foreground">
          {isToday ? selectedDay.format("D MMM YYYY, ") : ""}{city} time
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {!isToday ? (
          <button
            type="button"
            onClick={() => selectDate(todayDate)}
            className={cn(
              buttonVariants({ variant: "secondary", size: "sm" }),
              "h-11 rounded-lg px-3 text-sm font-medium",
            )}
          >
            Today
          </button>
        ) : null}
        <button
          type="button"
          onPointerDown={() => warm(nextDate)}
          onFocus={event => { if (event.target.matches(":focus-visible")) warm(nextDate); }}
          onClick={() => selectDate(nextDate)}
          className={cn(arrowClass, nextDisabled && "pointer-events-none opacity-40")}
          disabled={nextDisabled}
          tabIndex={nextDisabled ? -1 : undefined}
          aria-label={`View ${selectedDay.add(1, "day").format("D MMMM YYYY")}`}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
