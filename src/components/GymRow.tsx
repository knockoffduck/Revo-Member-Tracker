import type { Gym } from "../app/gyms/_types";
import { getCrowdLevelMeta } from "./CrowdLevelBadge";

export default function GymRow(props: {
  gym: Gym;
  access?: { closed: boolean; label: string } | null;
  saved: boolean;
  toggle: (name: string) => void;
  hidden?: boolean;
}) {
  const { gym, toggle } = props;
  const { gymName: name, percentage: p } = gym;
  const crowd = p == null ? null : getCrowdLevelMeta(p);
  return (
    <div class={`gym-row ${props.hidden ? "hidden" : "flex"} items-center gap-2 px-1 hover:bg-muted/40 sm:gap-5 sm:px-5`}>
      <button
        class="grid size-11 shrink-0 place-items-center text-muted-foreground aria-pressed:text-red-500"
        aria-label={"Favourite " + name}
        aria-pressed={props.saved}
        onClick={() => toggle(name)}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill={props.saved ? "currentColor" : "none"}
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="lucide lucide-heart lucide-icon"
          aria-hidden="true"
        >
          <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5" />
        </svg>
      </button>
      <a
        href={"/gyms/" + encodeURIComponent(name)}
        data-astro-prefetch="hover"
        class="flex min-w-0 flex-1 items-center gap-3 py-5 sm:gap-8"
      >
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-bold">{name}</h2>
          {props.access && (
            <p class="text-sm font-medium text-muted-foreground">
              {props.access.label}
            </p>
          )}
          <p class="text-sm text-muted-foreground">
            {gym.state} · {gym.squatRacks} racks
            <span class="sm:hidden"> · {gym.count} members</span>
          </p>
        </div>
        <span class="hidden w-32 sm:block">{gym.count} members</span>
        <span
          class={
            "hidden w-28 font-semibold sm:block " +
            (props.access?.closed
              ? "text-muted-foreground"
              : crowd?.textClasses)
          }
        >
          {props.access?.closed ? "Closed" : (crowd?.label ?? "Unknown")}
        </span>
        <span class="w-16 text-right text-lg font-bold tabular-nums sm:w-32">
          {p == null ? "—" : Math.round(p) + "%"}
          <span class="mt-1 block h-1.5 overflow-hidden rounded-full bg-secondary">
            <span
              class={"block h-full rounded-full " + crowd?.barClasses}
              style={{ width: Math.min(100, p ?? 0) + "%" }}
            />
          </span>
        </span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="lucide lucide-chevron-right lucide-icon text-muted-foreground"
          aria-hidden="true"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
      </a>
    </div>
  );
}
