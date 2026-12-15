import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { WeekPlannerHeader } from "./WeekPlanner";
import { GymChartFrame } from "./GymChartFrame";

export default function GymContentSkeleton({ today = true }: { today?: boolean }) {
  return (
    <div className="flex w-full flex-col gap-4" aria-hidden="true">
      <div className="grid gap-4 lg:grid-cols-[minmax(340px,1fr)_minmax(0,2fr)]">
      <div className="relative rounded-xl border bg-card p-5 sm:p-6">
        {today && <Skeleton className="mx-auto mb-6 h-44 w-44 rounded-full" />}
        <Skeleton className="absolute right-4 top-4 h-6 w-6 rounded-full" />
        <div className="grid grid-cols-1 items-center gap-5">
          <div className="pr-8 lg:pr-0">
            <Skeleton className="h-7 w-64 max-w-full" />
            {today && (
              <div className="mt-2 flex items-end gap-3">
                <Skeleton className="h-10 w-16" />
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-16" />
              </div>
            )}
            <Skeleton className="mt-2 h-5 w-80 max-w-full" />
          </div>
          <div className="grid gap-4 border-t pt-4 min-[360px]:grid-cols-2">
            {["quiet", "peak"].map((period) => (
              <div key={period} className="grid grid-cols-1 gap-1">
                <Skeleton className="h-5 w-28 max-w-full" />
                <Skeleton className="h-5 w-36 max-w-full sm:h-7" />
                <Skeleton className="h-4 w-24 sm:h-5" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <GymChartFrame
        description={
          <span className="animate-pulse rounded-md bg-primary/10 text-transparent">
            Today compared with a typical Saturday
          </span>
        }
        insight={today && <span className="block h-5 w-44 max-w-full animate-pulse rounded-md bg-primary/10" />}
      />

      </div>
      <Card>
        <WeekPlannerHeader />
        <CardContent className="pt-0">
          <div className="hidden grid-cols-[3.25rem_repeat(6,1fr)] gap-1 sm:grid">
            <span />
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="mx-auto h-4 w-12" />)}
          </div>
          <div className="mt-2 space-y-1.5">
            {Array.from({ length: 7 }, (_, day) => (
              <div key={day} className="grid grid-cols-1 gap-1.5 rounded-lg border border-transparent px-3 py-2.5 sm:grid-cols-[3.25rem_repeat(6,1fr)_10rem] sm:items-center">
                <div className="grid gap-1">
                  <Skeleton className="h-4 w-12" />
                  <Skeleton className="h-4 w-10" />
                </div>
                <div className="grid grid-cols-6 gap-1 sm:contents">
                  {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-6 rounded sm:h-7" />)}
                </div>
                <Skeleton className="h-10 w-full min-[460px]:h-5 sm:h-10" />
              </div>
            ))}
          </div>
          <Skeleton className="mt-3 h-4 w-80 max-w-full" />
        </CardContent>
      </Card>

      <Card className="border-border/60 bg-card/60 shadow-none">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-1 gap-3">
            <Skeleton className="h-6 w-72 max-w-full" />
            <Skeleton className="h-5 w-40" />
          </div>
          <Skeleton className="h-10 w-full sm:w-40" />
        </CardContent>
      </Card>
    </div>
  );
}
