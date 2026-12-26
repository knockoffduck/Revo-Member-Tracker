import { cn } from "@/lib/utils";
import { getCrowdLevelMeta } from "./crowd-level";

interface CrowdLevelBadgeProps {
  percentage: number;
}

export default function CrowdLevelBadge({
  percentage,
}: CrowdLevelBadgeProps) {
  const { label, colorClasses } = getCrowdLevelMeta(percentage);

  return (
    <span
      class={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        colorClasses,
      )}
    >
      {label} ({Math.round(percentage)}%)
    </span>
  );
}
