import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import RefreshButton from "./RefreshButton";
import { Skeleton } from "@/components/ui/skeleton";

export function GymPlotSkeleton() {
  return (
    <div aria-hidden="true">
      <Skeleton className="h-[230px] w-full sm:h-[260px]" />
      <div className="mt-3 flex justify-center gap-5">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-24" />
      </div>
    </div>
  );
}

export function GymChartFrame({ description, insight, children }: {
  description: React.ReactNode;
  insight?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Card className="w-full overflow-hidden">
      <CardHeader className="gap-4 border-b px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex items-start justify-between gap-2">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-1 text-left">
            <CardTitle className="text-xl">Member activity</CardTitle>
            <CardDescription className="max-w-[28rem] text-sm leading-relaxed">
              {description}
            </CardDescription>
            {insight ? (
              <p className="pt-1 text-sm font-medium text-foreground/90">{insight}</p>
            ) : null}
          </div>
          {children ? <RefreshButton className="h-11" /> : <Skeleton className="h-11 w-24" />}
        </div>
      </CardHeader>
      <CardContent className="px-3 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
        {children ?? <GymPlotSkeleton />}
      </CardContent>
    </Card>
  );
}
