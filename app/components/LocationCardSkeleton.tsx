import { Skeleton } from "@/components/ui/skeleton";

/** Matches the settled card: name, big % full, member count, bar, racks, footer. */
export function LocationCardSkeleton() {
    return (
        <div className="w-full max-w-none rounded-xl overflow-hidden border border-border bg-card">
            {/* Header */}
            <div className="p-5 pb-2 flex justify-between items-start">
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-7 w-40 bg-muted" />
                    <div className="flex items-center gap-1.5 mt-1">
                        <Skeleton className="h-2.5 w-2.5 rounded-full bg-muted" />
                        <Skeleton className="h-4 w-20 bg-muted" />
                    </div>
                </div>
                <Skeleton className="h-11 w-11 rounded-full bg-muted" />
            </div>

            {/* Main stat: % full leads, member count supports */}
            <div className="px-5 pb-4">
                <div className="flex items-baseline justify-between gap-3">
                    <Skeleton className="h-12 w-20 bg-muted" />
                    <Skeleton className="h-4 w-24 bg-muted" />
                </div>

                {/* Progress Bar */}
                <Skeleton className="mt-3 h-2.5 w-full rounded-full bg-muted" />

                {/* Capacity Label */}
                <div className="flex justify-between mt-2">
                    <Skeleton className="h-3 w-44 bg-muted" />
                </div>
            </div>

            {/* Racks strip */}
            <div className="border-t border-border px-5 py-3 flex items-center justify-between">
                <Skeleton className="h-4 w-20 bg-muted" />
                <Skeleton className="h-4 w-24 bg-muted" />
            </div>

            {/* Footer */}
            <div className="px-5 py-2.5 border-t border-border bg-muted/50 flex items-center justify-between">
                <Skeleton className="h-3 w-12 bg-muted" />
                <Skeleton className="h-3 w-24 bg-muted" />
            </div>
        </div>
    );
}
