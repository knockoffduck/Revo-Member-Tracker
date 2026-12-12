import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

/**
 * Mirrors the real detail order: verdict, chart, week
 * planner, then address/directions last. Heights match the settled page
 * so content does not jump when it arrives.
 */
export default function GymContentSkeleton() {
    return (
        <div className="flex flex-col gap-4 w-full">
            <div className="grid gap-4 lg:grid-cols-[minmax(340px,1fr)_minmax(0,2fr)]">
                {/* Verdict */}
                <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
                    <Skeleton className="h-7 w-72 max-w-full bg-muted" />
                    <Skeleton className="mt-2 h-4 w-full max-w-full bg-muted" />
                    <div className="mt-3 flex flex-wrap gap-2">
                        <Skeleton className="h-8 w-44 rounded-full bg-muted" />
                        <Skeleton className="h-8 w-40 rounded-full bg-muted" />
                    </div>
                </div>

                {/* Chart */}
                <Card className="w-full">
                    <CardHeader className="flex items-center gap-2 space-y-0 border-b py-5 sm:flex-row">
                        <div className="grid flex-1 gap-2 text-center sm:text-left">
                            <Skeleton className="h-6 w-32 bg-muted" />
                            <Skeleton className="h-4 w-48 bg-muted" />
                        </div>
                    </CardHeader>
                    <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
                        <Skeleton className="h-[230px] w-full bg-muted sm:h-[260px]" />
                    </CardContent>
                </Card>

            </div>
            {/* Week planner */}
            <Card>
                <CardContent className="space-y-2 p-4">
                    {Array.from({ length: 4 }).map((_, index) => (
                        <Skeleton key={index} className="h-12 w-full bg-muted" />
                    ))}
                </CardContent>
            </Card>

            {/* Address / directions moved to the end of the page */}
            <Card>
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-4 w-64 bg-muted" />
                        <Skeleton className="h-4 w-32 bg-muted" />
                    </div>
                    <Skeleton className="h-10 w-full sm:w-32 bg-muted" />
                </CardContent>
            </Card>
        </div>
    );
}
