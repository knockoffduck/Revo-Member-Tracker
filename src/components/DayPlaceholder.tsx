import { Card, CardContent, CardHeader, CardTitle } from "./Card";
import { WeekPlannerHeader } from "./WeekPlanner";

function Skeleton(props: { class: string }) {
  return <div class={"animate-pulse bg-primary/10 " + props.class} />;
}

// Keep the chart and week in place while a previous day is fetched.
export default function DayPlaceholder() {
  return (
    <div
      role="status"
      aria-label="Loading readings"
      class="flex w-full flex-col gap-4"
    >
      <div class="grid gap-4 lg:grid-cols-[minmax(340px,1fr)_minmax(0,2fr)]">
        <div class="relative rounded-xl border bg-card p-5 sm:p-6">
          <Skeleton class="absolute right-4 top-4 size-6 rounded-full" />
          <div class="pr-8 lg:pr-0">
            <Skeleton class="h-7 w-64 max-w-full rounded-md" />
            <Skeleton class="mt-2 h-5 w-80 max-w-full rounded-md" />
          </div>
          <div class="mt-5 grid gap-4 border-t pt-4 min-[360px]:grid-cols-2">
            {Array.from({ length: 2 }, () => (
              <div class="grid gap-1">
                <Skeleton class="h-5 w-28 max-w-full rounded-md" />
                <Skeleton class="h-5 w-36 max-w-full rounded-md sm:h-7" />
                <Skeleton class="h-4 w-24 rounded-md sm:h-5" />
              </div>
            ))}
          </div>
        </div>
        <Card>
          <CardHeader class="border-b px-4 py-4 sm:px-6 sm:py-5">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <CardTitle class="text-xl">Member activity</CardTitle>
                <Skeleton class="mt-1 h-5 w-64 max-w-full rounded-md" />
              </div>
              <Skeleton class="h-11 w-24 rounded-md" />
            </div>
          </CardHeader>
          <CardContent class="px-3 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
            <Skeleton class="h-[230px] w-full rounded-md sm:h-[260px]" />
            <div class="mt-3 flex justify-center gap-5">
              <Skeleton class="h-4 w-16 rounded-md" />
              <Skeleton class="h-4 w-16 rounded-md" />
              <Skeleton class="h-4 w-24 rounded-md" />
            </div>
          </CardContent>
        </Card>
      </div>
      <Card>
        <WeekPlannerHeader />
        <CardContent class="space-y-1.5 px-6 pb-6 pt-0">
          {Array.from({ length: 7 }, () => (
            <div class="grid grid-cols-1 gap-1.5 px-3 py-2.5 sm:grid-cols-[3.25rem_repeat(6,1fr)_10rem] sm:items-center">
              <Skeleton class="h-9 w-12 rounded-md" />
              <div class="grid grid-cols-6 gap-1 sm:contents">
                {Array.from({ length: 6 }, () => (
                  <Skeleton class="h-6 rounded sm:h-7" />
                ))}
              </div>
              <Skeleton class="h-10 w-full rounded-md min-[460px]:h-5 sm:h-10" />
            </div>
          ))}
          <Skeleton class="h-4 w-80 max-w-full rounded-md" />
        </CardContent>
      </Card>
    </div>
  );
}
