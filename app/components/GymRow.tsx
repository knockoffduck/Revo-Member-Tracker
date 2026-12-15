import { memo, useState } from "react";
import Link from "next/link";
import { Heart, ChevronRight } from "lucide-react";
import type { Gym } from "../gyms/_types";
import { getCrowdLevelMeta } from "./CrowdLevelBadge";

function GymRow({
  gym,
  access,
  saved,
  toggle,
}: {
  gym: Gym;
  access?: { closed: boolean; label: string } | null;
  saved: boolean;
  toggle: (name: string) => void;
}) {
  const { gymName: name, percentage: p } = gym;
  const [intent, setIntent] = useState(false);
  const crowd = p == null ? null : getCrowdLevelMeta(p);
  return (
    <div className="flex items-center gap-2 px-1 hover:bg-muted/40 sm:gap-5 sm:px-5">
      <button
        className="grid size-11 shrink-0 place-items-center text-muted-foreground aria-pressed:text-red-500"
        aria-label={"Favourite " + name}
        aria-pressed={saved}
        onClick={() => toggle(name)}
      >
        <Heart size={19} fill={saved ? "currentColor" : "none"} />
      </button>
      <Link
        prefetch={intent ? true : null}
        onMouseEnter={() => setIntent(true)}
        onFocus={() => setIntent(true)}
        href={"/gyms/" + encodeURIComponent(name)}
        className="flex min-w-0 flex-1 items-center gap-3 py-5 sm:gap-8"
      >
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">{name}</h2>
          {access && (
            <p className="text-sm font-medium text-muted-foreground">
              {access.label}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {gym.state} · {gym.squatRacks} racks
            <span className="sm:hidden"> · {gym.count} members</span>
          </p>
        </div>
        <span className="hidden w-32 sm:block">{gym.count} members</span>
        <span
          className={
            "hidden w-28 font-semibold sm:block " +
            (access?.closed ? "text-muted-foreground" : crowd?.textClasses)
          }
        >
          {access?.closed ? "Closed" : (crowd?.label ?? "Unknown")}
        </span>
        <span className="w-16 text-right text-lg font-bold tabular-nums sm:w-32">
          {p == null ? "—" : Math.round(p) + "%"}
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-secondary">
            <span
              className={"block h-full rounded-full " + crowd?.barClasses}
              style={{ width: Math.min(100, p ?? 0) + "%" }}
            />
          </span>
        </span>
        <ChevronRight size={17} className="text-muted-foreground" />
      </Link>
    </div>
  );
}

export default memo(GymRow);
