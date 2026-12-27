import "../styles/gym-row.css";
import { createStore } from "solid-js/store";
import { refreshLive } from "./live";
import { For, Show, Suspense, createMemo, createSignal, lazy, onMount, onCleanup } from "solid-js";
import {
  SORT_OPTIONS,
  getSortLabel,
  type SortKey,
} from "../app/gyms/_types";
import { gymAccess } from "../lib/gym-hours";
import { getCrowdLevelMeta } from "./crowd-level";
import { sortGyms } from "../lib/sortGyms";
import type { DataFreshness } from "../lib/fetchData";
import { expandGyms, type CompactGym } from "../lib/gym-props";
import { applyDirectoryPoll, type CompactDirectoryPoll } from "../lib/live-poll";
import {
  Search,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
} from "lucide-solid";
import { favorites } from "./favorites";
import GymRow from "./GymRow";
import StaleDataBanner, { formatFreshnessAge } from "./StaleDataBanner";
import RefreshButton from "./RefreshButton";
const LocationCard = lazy(async () => ({
  default: (await import("./LocationCard")).LocationCard,
}));
type SortDropdownProps = {
  label: string;
  sortKey: SortKey;
  sortDirection: "asc" | "desc";
  isOpen: boolean;
  onToggle: () => void;
  onSort: (key: SortKey) => void;
  onToggleDirection: () => void;
  containerRef: (el: HTMLDivElement) => void;
};

function SortDropdown(props: SortDropdownProps) {
  const sections = [
    {
      title: "Occupancy",
      options: SORT_OPTIONS.filter((opt) => opt.section === "occupancy"),
    },
    {
      title: "Facilities",
      options: SORT_OPTIONS.filter((opt) => opt.section === "facilities"),
    },
    {
      title: "General",
      options: SORT_OPTIONS.filter((opt) => opt.section === "general"),
    },
  ].filter((section) => section.options.length > 0);

  return (
    <div class="flex items-center gap-1.5" ref={props.containerRef}>
      <div class="relative min-w-0 flex-1 sm:flex-none">
        <button
          type="button"
          onClick={props.onToggle}
          aria-expanded={props.isOpen}
          aria-haspopup="menu"
          class="flex h-11 w-full items-center justify-between gap-3 rounded-lg border border-muted-foreground bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 sm:min-w-[11rem]"
        >
          <span class="truncate">{props.label}</span>
          <ChevronDown
            size={16}
            class={`shrink-0 text-muted-foreground motion-safe:transition-transform ${props.isOpen ? "rotate-180" : ""}`}
          />
        </button>

        {props.isOpen && (
          <div
            role="menu"
            class="absolute left-0 top-full z-[60] mt-2 min-w-[13rem] rounded-xl border border-border bg-popover py-2 text-popover-foreground shadow-lg"
          >
            {sections.map((section, index) => (
              <div>
                {index > 0 ? <div class="mx-3 my-2 h-px bg-border" /> : null}
                <div class="px-4 pb-1 pt-2 text-xs font-medium text-muted-foreground">
                  {section.title}
                </div>
                {section.options.map((option) => (
                  <button
                    role="menuitemradio"
                    aria-checked={props.sortKey === option.key}
                    onClick={() => props.onSort(option.key)}
                    class={`flex w-full items-center justify-between px-4 py-2 text-left text-sm transition-colors ${
                      props.sortKey === option.key
                        ? "bg-primary/10 text-primary"
                        : "hover:bg-muted/60"
                    }`}
                  >
                    <span>{option.label}</span>
                    {props.sortKey === option.key ? (
                      props.sortDirection === "asc" ? (
                        <ArrowUp size={14} aria-hidden="true" />
                      ) : (
                        <ArrowDown size={14} aria-hidden="true" />
                      )
                    ) : null}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={props.onToggleDirection}
        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-muted-foreground bg-background transition-colors hover:bg-muted/50"
        aria-label={
          props.sortDirection === "asc" ? "Sort descending" : "Sort ascending"
        }
        title={
          props.sortDirection === "asc"
            ? "Switch to descending"
            : "Switch to ascending"
        }
      >
        {props.sortDirection === "asc" ? (
          <ArrowUp size={16} class="text-muted-foreground" aria-hidden="true" />
        ) : (
          <ArrowDown
            size={16}
            class="text-muted-foreground"
            aria-hidden="true"
          />
        )}
      </button>
    </div>
  );
}

type Settings = {
  query: string;
  quietOnly: boolean;
  showClosed: boolean;
  selectedState: string;
  sortKey: SortKey;
  sortDirection: "asc" | "desc";
  favoritesOnly: boolean;
};
const defaults: Settings = {
  query: "",
  selectedState: "All States",
  showClosed: false,
  quietOnly: false,
  sortKey: "percentage",
  sortDirection: "asc",
  favoritesOnly: false,
};
const key = "revo.gymList.v1";
export default function Directory(initial: {
  data: CompactGym[];
  view: string | null;
  now: number;
  freshness: DataFreshness;
}) {
  const initialData = expandGyms(initial.data);
  const [props, apply] = createStore({
    ...initial,
    data: initialData,
  });
  let knownTimestamp = initialData[0]?.created ?? "";
  refreshLive<CompactDirectoryPoll>(
    () =>
      "/live.json?compact=1" +
      (knownTimestamp ? "&since=" + encodeURIComponent(knownTimestamp) : ""),
    (poll) => {
      if (poll.changed) {
        apply("data", (data) => applyDirectoryPoll(data, poll));
        if (poll.timestamp) knownTimestamp = poll.timestamp;
      }
      apply({ now: poll.now, freshness: poll.freshness });
    },
  );

  const { has: isFavorite, toggle: toggleFavorite } = favorites();
  const [settings, set] = createSignal({
    ...defaults,
    favoritesOnly: props.view === "saved",
  });
  const [columns, setColumns] = createSignal<number | "auto">("auto");
  const [maxColumns, setMaxColumns] = createSignal(4);
  const [filtersOpen, setFiltersOpen] = createSignal(false);
  const [isDropdownOpen, setIsDropdownOpen] = createSignal(false);
  let dropdownRef: HTMLDivElement | undefined;
  const isShowingFavorites = () => settings().favoritesOnly;
  const access = createMemo(
    () => new Map(props.data.map((g) => [g.id, gymAccess(g, props.now)])),
  );
  const uniqueStates = createMemo(() =>
    [...new Set(props.data.map((g) => g.state))].sort(),
  );
  const activeFilterCount = () =>
    [
      settings().selectedState !== "All States",
      settings().quietOnly,
      settings().showClosed,
      isShowingFavorites(),
    ].filter(Boolean).length;
  const sortedGyms = createMemo(() => {
    const s = settings();
    const sort = { key: s.sortKey, direction: s.sortDirection };
    if (s.sortKey !== "areaSize" && s.sortKey !== "rackAmount")
      return sortGyms(props.data, sort);
    const eligible = props.data.filter((g) =>
      s.sortKey === "areaSize" ? g.areaSize >= 1 : g.squatRacks >= 1,
    );
    const missing = props.data.filter((g) =>
      s.sortKey === "areaSize" ? g.areaSize < 1 : g.squatRacks < 1,
    );
    return [...sortGyms(eligible, sort), ...missing];
  });
  const searchText = createMemo(() => {
    const map = new Map<string, string>();
    for (const g of props.data) {
      map.set(
        g.id,
        [g.gymName, g.address, g.state, g.postcode, g.suburb]
          .join(" ")
          .toLowerCase(),
      );
    }
    return map;
  });
  const visibleIds = createMemo(() => {
    const s = settings();
    const query = s.query.toLowerCase();
    const ids = new Set<string>();
    for (const g of props.data) {
      if (s.sortKey === "areaSize" && g.areaSize < 1) continue;
      if (s.sortKey === "rackAmount" && g.squatRacks < 1) continue;
      if ((!s.showClosed || s.quietOnly) && access().get(g.id)?.closed)
        continue;
      if (
        s.quietOnly &&
        (g.percentage == null ||
          getCrowdLevelMeta(g.percentage).label !== "Quiet")
      )
        continue;
      if (s.selectedState !== "All States" && s.selectedState !== g.state)
        continue;
      if (isShowingFavorites() && !isFavorite(g.gymName)) continue;
      if (query && !searchText().get(g.id)?.includes(query)) continue;
      ids.add(g.id);
    }
    return ids;
  });
  const visibleCount = () => visibleIds().size;
  // The Favourites view starts from local/account preferences, so render only
  // matching rows instead of SSR-ing and hydrating the full directory first.
  const renderedGyms = createMemo(() =>
    isShowingFavorites()
      ? sortedGyms().filter((gym) => visibleIds().has(gym.id))
      : sortedGyms(),
  );
  function updateSettings(changes: Partial<Settings>) {
    const previous = settings();
    const next = { ...previous, ...changes };
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
    if (
      changes.favoritesOnly !== undefined &&
      changes.favoritesOnly !== previous.favoritesOnly
    ) {
      const url = new URL(location.href);
      url.searchParams.set("view", changes.favoritesOnly ? "saved" : "all");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  }
  const resetSettings = () => updateSettings(defaults);
  const handleToggleQuiet = () =>
    updateSettings({ quietOnly: !settings().quietOnly, showClosed: false });
  const handleToggleFavorites = () =>
    updateSettings({ favoritesOnly: !isShowingFavorites() });
  const handleStateChange = (selectedState: string) =>
    updateSettings({ selectedState });
  function handleSort(sortKey: SortKey) {
    const descending =
      sortKey === settings().sortKey
        ? settings().sortDirection === "asc"
        : ["areaSize", "rackAmount"].includes(sortKey);
    updateSettings({ sortKey, sortDirection: descending ? "desc" : "asc" });
    setIsDropdownOpen(false);
  }
  const handleToggleDirection = () => handleSort(settings().sortKey);
  onMount(() => {
    try {
      const preferred = JSON.parse(document.body.dataset.account ?? "null");
      const savedView = props.view
        ? props.view === "saved"
        : Array.isArray(preferred) && preferred.length > 0;
      set({ ...defaults, favoritesOnly: savedView });
      const s = JSON.parse(localStorage.getItem(key) || "{}");
      if (
        typeof s.query === "string" &&
        typeof s.selectedState === "string" &&
        (s.selectedState === defaults.selectedState ||
          uniqueStates().includes(s.selectedState)) &&
        typeof s.quietOnly === "boolean" &&
        typeof s.showClosed === "boolean" &&
        (s.favoritesOnly === undefined || typeof s.favoritesOnly === "boolean") &&
        ["asc", "desc"].includes(s.sortDirection) &&
        SORT_OPTIONS.some((o) => o.key === s.sortKey)
      )
        set({
          ...defaults,
          ...s,
          favoritesOnly: props.view
            ? props.view === "saved"
            : (s.favoritesOnly ?? savedView),
        });
    } catch {}
    function resize() {
      const w = innerWidth;
      setMaxColumns(w < 640 ? 1 : w < 1024 ? 2 : w < 1280 ? 3 : 4);
      if (Number(columns()) > maxColumns()) setColumns("auto");
    }
    const close = (e: MouseEvent) => {
      if (!dropdownRef?.contains(e.target as Node)) setIsDropdownOpen(false);
    };
    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("mousedown", close);
    onCleanup(() => {
      window.removeEventListener("resize", resize);
      document.removeEventListener("mousedown", close);
    });
  });
  const gridClassMap: Record<string | number, string> = {
    1: "grid-cols-1",
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
  };

  const currentSortLabel = () => getSortLabel(settings().sortKey);

  const favoritesToggle = () => (
    <label class="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
      <span>Favourites only</span>
      <button
        type="button"
        role="switch"
        aria-checked={isShowingFavorites()}
        aria-label="Show favourites only"
        onClick={handleToggleFavorites}
        class={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors ${
          isShowingFavorites() ? "bg-primary" : "bg-input"
        }`}
      >
        <span
          aria-hidden="true"
          class={`inline-block h-5 w-5 transform rounded-full bg-background shadow motion-safe:transition-transform ${
            isShowingFavorites() ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </label>
  );

  const quietToggle = (
    <label class="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
      <span>Quiet only</span>
      <button
        type="button"
        role="switch"
        aria-checked={settings().quietOnly}
        aria-label="Show quiet gyms only"
        onClick={handleToggleQuiet}
        class={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors ${
          settings().quietOnly ? "bg-primary" : "bg-input"
        }`}
      >
        <span
          aria-hidden="true"
          class={`inline-block h-5 w-5 transform rounded-full bg-background shadow motion-safe:transition-transform ${
            settings().quietOnly ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </label>
  );

  const stateSelect = (
    <label class="flex items-center gap-2 text-sm text-muted-foreground">
      <span class="sr-only">Filter by state</span>
      <span aria-hidden="true">State</span>
      <span class="relative">
        <select
          class="h-11 appearance-none rounded-lg border border-muted-foreground bg-background pl-3 pr-8 text-sm text-foreground outline-none focus:ring-1 focus:ring-ring"
          value={settings().selectedState}
          onChange={(e) => handleStateChange(e.target.value)}
          aria-label="Filter by state"
        >
          <option value="All States">All states</option>
          {uniqueStates().map((state) => (
            <option value={state}>{state}</option>
          ))}
        </select>
        <ChevronDown
          size={14}
          class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
      </span>
    </label>
  );

  const layoutSelect = (
    <label class="hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
      <span class="sr-only">Column layout</span>
      <span aria-hidden="true">Layout</span>
      <span class="relative">
        <select
          class="h-11 appearance-none rounded-lg border border-muted-foreground bg-background pl-3 pr-8 text-sm text-foreground outline-none focus:ring-1 focus:ring-ring"
          value={columns()}
          onPointerEnter={() => void import("./LocationCard")}
          onFocus={() => void import("./LocationCard")}
          onChange={(e) =>
            setColumns(
              e.target.value === "auto" ? "auto" : Number(e.target.value),
            )
          }
          aria-label="Column layout"
        >
          <option value="auto">List</option>
          {Array.from({ length: 4 }, (_, i) => i + 1)
            .filter((num) => num <= maxColumns())
            .map((num) => (
              <option value={num}>
                {num} column{num === 1 ? "" : "s"}
              </option>
            ))}
        </select>
        <ChevronDown
          size={14}
          class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
      </span>
    </label>
  );

  return (
    <div class="min-h-screen bg-background text-foreground">
      <div class="mx-auto max-w-7xl">
        <header class="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 class="text-2xl font-semibold tracking-tight sm:text-5xl">
              {isShowingFavorites() ? "Favourites" : "All gyms"}
            </h1>
            <p class="mt-1 text-sm text-muted-foreground">
              {visibleCount() === props.data.length
                ? `${props.data.length} Revo locations, ${
                    props.freshness?.stale
                      ? `last updated ${formatFreshnessAge(props.freshness.ageMinutes)}`
                      : "live"
                  }`
                : `${visibleCount()} of ${props.data.length} locations`}
            </p>
          </div>
          <RefreshButton class="h-11" />
        </header>

        {props.freshness ? (
          <StaleDataBanner freshness={props.freshness} className="mb-5" />
        ) : null}

        <div class="relative z-20 mb-5 border-b border-border pb-5">
          <div class="flex items-center gap-2">
            <div class="relative min-w-0 flex-1">
              <Search
                class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                size={18}
                aria-hidden="true"
              />
              <input
                type="search"
                placeholder="Find a gym"
                aria-label="Search by suburb, postcode or gym"
                class="h-11 w-full rounded-xl border border-muted-foreground bg-background pl-10 pr-4 text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring"
                value={settings().query}
                onInput={(e) => updateSettings({ query: e.target.value })}
              />
            </div>

            <div class="hidden sm:block">{favoritesToggle()}</div>

            <button
              type="button"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen()}
              aria-label={
                activeFilterCount() > 0
                  ? `Filters, ${activeFilterCount()} active`
                  : "Filters"
              }
              class="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-muted-foreground bg-background transition-colors hover:bg-muted/50 sm:hidden"
            >
              <SlidersHorizontal size={18} aria-hidden="true" />
              {activeFilterCount() > 0 ? (
                <span class="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground">
                  {activeFilterCount()}
                </span>
              ) : null}
            </button>
          </div>

          {/* Filters: collapsed on phones, always visible from sm up */}
          <div
            class={`${filtersOpen() ? "block" : "hidden"} mt-4 space-y-4 border-t border-border pt-4 sm:mt-4 sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:space-y-0 sm:border-0 sm:pt-0`}
          >
            <SortDropdown
              label={currentSortLabel()}
              sortKey={settings().sortKey}
              sortDirection={settings().sortDirection}
              isOpen={isDropdownOpen()}
              onToggle={() => setIsDropdownOpen((open) => !open)}
              onSort={handleSort}
              onToggleDirection={handleToggleDirection}
              containerRef={(el) => (dropdownRef = el)}
            />
            {stateSelect}
            {quietToggle}
            <label class="flex cursor-pointer items-center gap-2 text-sm font-medium text-muted-foreground">
              <input
                type="checkbox"
                class="size-4 accent-primary"
                checked={settings().showClosed}
                onChange={(event) =>
                  updateSettings({
                    showClosed: event.target.checked,
                    quietOnly: false,
                  })
                }
              />
              Show closed gyms
            </label>
            {layoutSelect}
            <button
              type="button"
              onClick={resetSettings}
              class="h-11 text-sm font-medium underline underline-offset-4"
            >
              Reset filters
            </button>
            <div class="sm:hidden">{favoritesToggle()}</div>
          </div>
        </div>

        <Show when={columns() === "auto"} fallback={
          <Suspense fallback={<div class="min-h-64 rounded-2xl border bg-card" aria-hidden="true" />}>
            <div class={`grid ${gridClassMap[columns()]} gap-5 ${visibleCount() === 0 ? "hidden" : ""}`}>
              <For each={renderedGyms()}>
                {(gym) => (
                  <LocationCard
                    gym={gym}
                    now={props.now}
                    access={access().get(gym.id)}
                    className="max-w-none"
                    isFavorite={isFavorite(gym.gymName)}
                    onToggleFavorite={toggleFavorite}
                    stale={props.freshness?.stale ?? false}
                    hidden={!visibleIds().has(gym.id)}
                  />
                )}
              </For>
            </div>
          </Suspense>
        }>
          <div class={`divide-y rounded-2xl border bg-card ${visibleCount() === 0 ? "hidden" : ""}`}>
            <For each={renderedGyms()}>
              {(gym) => (
                <GymRow
                  access={access().get(gym.id)}
                  gym={gym}
                  saved={isFavorite(gym.gymName)}
                  toggle={toggleFavorite}
                  hidden={!visibleIds().has(gym.id)}
                />
              )}
            </For>
          </div>
        </Show>
        <Show when={visibleCount() === 0}>
          <div class="flex flex-col items-center justify-center p-12 text-center text-muted-foreground">
            <Search size={40} class="mb-4 opacity-30" aria-hidden="true" />
            <p class="text-lg font-medium text-foreground">No gyms found</p>
            <p class="mt-1 max-w-xs text-sm">
              {settings().query
                ? `Nothing matches "${settings().query}". Try a suburb, postcode or different name.`
                : "Try clearing the state filter or turning off quiet only."}
            </p>
            {(settings().query || activeFilterCount() > 0) && (
              <button
                type="button"
                onClick={resetSettings}
                class="mt-4 h-11 rounded-lg border border-muted-foreground px-4 text-sm font-medium text-foreground hover:bg-muted/50"
              >
                Clear filters
              </button>
            )}
          </div>
        </Show>
      </div>
    </div>
  );
}
