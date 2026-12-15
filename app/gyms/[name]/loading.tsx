import GymContentSkeleton from "@/app/components/GymContentSkeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-8" aria-busy="true">
      <div className="flex flex-col justify-between gap-4 py-5 sm:py-7 md:flex-row md:items-center">
        <div className="flex items-center justify-between gap-4 md:justify-start">
          <Skeleton className="h-9 w-40 sm:h-10" />
          <Skeleton className="h-11 w-32" />
        </div>
        <div className="flex items-center justify-between gap-2 md:gap-4">
          <Skeleton className="h-11 w-11 rounded-lg" />
          <div className="grid justify-items-center gap-1">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-16" />
          </div>
          <Skeleton className="h-11 w-11 rounded-lg" />
        </div>
      </div>
      <GymContentSkeleton />
    </div>
  );
}
