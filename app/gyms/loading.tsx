import { LocationCardSkeleton } from "@/app/components/LocationCardSkeleton";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the real GymList shell (title, filter bar, 1/2/3-column grid)
 * with theme tokens, so the settled layout does not reshuffle.
 */
export default function Loading() {
    return (
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-8 sm:py-9">
            <div className="bg-background min-h-screen text-foreground">
                <div className="max-w-7xl mx-auto">
                    <div className="mb-5">
                        <Skeleton className="h-8 w-24 bg-muted" />
                        <Skeleton className="mt-2 h-4 w-64 bg-muted" />
                    </div>

                    {/* Filter bar: search row, then sort/state row */}
                    <div className="relative z-20 mb-5 border-b border-border pb-5">
                        <div className="flex items-center gap-2">
                            <Skeleton className="h-11 flex-1 rounded-xl bg-muted" />
                            <Skeleton className="hidden h-11 w-36 sm:block bg-muted" />
                        </div>
                        <div className="mt-4 hidden items-center gap-x-5 sm:flex">
                            <Skeleton className="h-11 w-44 rounded-lg bg-muted" />
                            <Skeleton className="h-11 w-28 rounded-lg bg-muted" />
                            <Skeleton className="h-11 w-32 rounded-lg bg-muted" />
                        </div>
                    </div>

                    {/* Grid of Card Skeletons */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <LocationCardSkeleton key={i} />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
