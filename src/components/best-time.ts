import type { TrendSlot } from "@/lib/fetchData";

/**
 * Best-time maths over the weekday trend curve.
 *
 * Everything here works on "typical" values (weekday averages), never on a
 * promise about today. A window is only offered when the underlying slots
 * have enough samples behind them, so a thin history yields no answer
 * instead of a confident guess.
 */

export type TimeWindow = {
  /** "HH:MM" slot the window starts in. */
  start: string;
  /** "HH:MM" slot the window ends at (exclusive). */
  end: string;
  /** Mean typical members across the window. */
  average: number;
  /** Mean sampleCount across the window (confidence proxy). */
  sampleCount: number;
};

const SLOT_MINUTES = 15;
const WINDOW_SLOTS = 4; // one hour
/** Below this many samples per slot on average, don't recommend a window. */
const MIN_SAMPLE_COUNT = 5;

export const estimatedCapacity = (areaSize: number): number =>
  areaSize > 0 ? Math.floor(areaSize / 5) : 0;

/** "14:30" -> "2:30pm"; "00:00" -> "12am". */
export function formatSlotTime(time: string): string {
  const [rawHour = "0", rawMinute = "0"] = time.split(":");
  const hour = Number(rawHour);
  const minute = Number(rawMinute);
  const suffix = hour < 12 ? "am" : "pm";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return minute === 0
    ? `${displayHour}${suffix}`
    : `${displayHour}:${String(minute).padStart(2, "0")}${suffix}`;
}

/** "2:30 to 4:30pm" when both ends share a meridiem, else "11am to 1pm". */
export function formatWindowRange(window: TimeWindow): string {
  const start = formatSlotTime(window.start);
  const end = formatSlotTime(window.end === "24:00" ? "00:00" : window.end);
  const startSuffix = start.slice(-2);
  const endSuffix = end.slice(-2);
  const startLabel = startSuffix === endSuffix ? start.slice(0, -2) : start;
  return `${startLabel} to ${end}`;
}

function slotToMinutes(time: string): number {
  const [h = "0", m = "0"] = time.split(":");
  return Number(h) * 60 + Number(m);
}

function minutesToSlot(total: number): string {
  if (total >= 24 * 60) return "24:00";
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Minute-of-day per slot, cached by slots-array identity. Trend slot arrays
 * are treated as immutable once fetched; a new array gets a fresh parse.
 */
const minutesCache = new WeakMap<TrendSlot[], number[]>();

function slotMinutes(slots: TrendSlot[]): number[] {
  let minutes = minutesCache.get(slots);
  if (minutes === undefined) {
    minutes = new Array<number>(slots.length);
    for (let i = 0; i < slots.length; i += 1) {
      minutes[i] = slotToMinutes(slots[i].time);
    }
    minutesCache.set(slots, minutes);
  }
  return minutes;
}

type ScoredWindows = { windows: TimeWindow[]; starts: number[] };

/**
 * Scored windows cached by slots-array identity, along with each window's
 * start minute. Callers reuse the same weekday array across the verdict,
 * week outlook and day detail, so parsing/sorting happens once per array.
 */
const scoredWindowsCache = new WeakMap<TrendSlot[], ScoredWindows>();

/** Every contiguous one-hour window whose slots all carry enough samples. */
function scoredWindows(slots: TrendSlot[]): ScoredWindows {
  const cached = scoredWindowsCache.get(slots);
  if (cached !== undefined) return cached;

  const minutes = slotMinutes(slots);
  const order: number[] = [];
  for (let i = 0; i < slots.length; i += 1) {
    if (slots[i].sampleCount >= MIN_SAMPLE_COUNT) order.push(i);
  }
  order.sort((a, b) => minutes[a] - minutes[b]);

  const windows: TimeWindow[] = [];
  const starts: number[] = [];
  const span = WINDOW_SLOTS * SLOT_MINUTES;
  for (let i = 0; i + WINDOW_SLOTS <= order.length; i += 1) {
    const first = order[i];
    const startMinutes = minutes[first];
    let contiguous = true;
    for (let j = 1; j < WINDOW_SLOTS; j += 1) {
      if (minutes[order[i + j]] !== startMinutes + j * SLOT_MINUTES) {
        contiguous = false;
        break;
      }
    }
    if (!contiguous) continue;
    let averageTotal = 0;
    let sampleTotal = 0;
    for (let j = 0; j < WINDOW_SLOTS; j += 1) {
      const slot = slots[order[i + j]];
      averageTotal += slot.average;
      sampleTotal += slot.sampleCount;
    }
    windows.push({
      start: slots[first].time,
      end: minutesToSlot(startMinutes + span),
      average: Math.round(averageTotal / WINDOW_SLOTS),
      sampleCount: Math.round(sampleTotal / WINDOW_SLOTS),
    });
    starts.push(startMinutes);
  }

  const scored = { windows, starts };
  scoredWindowsCache.set(slots, scored);
  return scored;
}

/**
 * Recommendation windows only start between 5am and 11pm. Overnight slots
 * are often near zero and would make "quietest at 1am" the answer for
 * almost every gym, which is true and useless.
 */
function inRecommendationHours(start: number): boolean {
  return start >= 5 * 60 && start < 23 * 60;
}

/**
 * Quietest (or busiest) sustained hour in the curve. `fromTime` ("HH:MM")
 * restricts the search to windows starting at or after that time, which is
 * how "quietest for the rest of today" is answered.
 */
export function findTypicalWindow(
  slots: TrendSlot[],
  kind: "quietest" | "busiest",
  opts: { fromTime?: string } = {},
): TimeWindow | null {
  const { windows, starts } = scoredWindows(slots);
  const from = opts.fromTime ? slotToMinutes(opts.fromTime) : null;
  let best: TimeWindow | null = null;
  for (let i = 0; i < windows.length; i += 1) {
    const start = starts[i];
    if (!inRecommendationHours(start) || (from !== null && !(start >= from)))
      continue;
    const window = windows[i];
    if (
      best === null ||
      (kind === "quietest"
        ? window.average < best.average
        : window.average > best.average)
    ) {
      best = window;
    }
  }
  return best;
}

/**
 * First future one-hour window that counts as quiet: under 30% of estimated
 * capacity when capacity is known, otherwise under 60% of the day's peak
 * window. Returns null when nothing later today qualifies.
 */
export function findNextQuietWindow(
  slots: TrendSlot[],
  opts: { fromTime: string; estimatedCapacityValue: number },
): TimeWindow | null {
  const { windows, starts } = scoredWindows(slots);
  const from = slotToMinutes(opts.fromTime);
  let eligible = false;
  for (let i = 0; i < windows.length; i += 1) {
    if (inRecommendationHours(starts[i]) && starts[i] >= from) {
      eligible = true;
      break;
    }
  }
  if (!eligible) return null;

  const peak = findTypicalWindow(slots, "busiest");
  const threshold =
    opts.estimatedCapacityValue > 0
      ? opts.estimatedCapacityValue * 0.3
      : peak
        ? peak.average * 0.6
        : Number.POSITIVE_INFINITY;

  for (let i = 0; i < windows.length; i += 1) {
    if (
      inRecommendationHours(starts[i]) &&
      starts[i] >= from &&
      windows[i].average <= threshold
    ) {
      return windows[i];
    }
  }
  return null;
}

/** Direction of the typical curve over the next hour, for "quietening down" copy. */
export function typicalDirection(
  slots: TrendSlot[],
  fromTime: string,
): "rising" | "falling" | "steady" | null {
  const { windows, starts } = scoredWindows(slots);
  const from = slotToMinutes(fromTime);
  let count = 0;
  let first = 0;
  let later = 0;
  let fifth = 0;
  for (let i = 0; i < windows.length; i += 1) {
    if (!inRecommendationHours(starts[i]) || !(starts[i] >= from)) continue;
    const average = windows[i].average;
    if (count === 0) first = average;
    if (count === 4) fifth = average;
    later = average;
    count += 1;
  }
  if (count < 2) return null;
  if (count >= 5) later = fifth;
  const tolerance = Math.max(2, Math.ceil(first * 0.1));
  if (later > first + tolerance) return "rising";
  if (later < first - tolerance) return "falling";
  return "steady";
}

/**
 * Six blocks across the day (5am to 11pm) with mean typical members as a
 * share of estimated capacity, for the week heatmap. Null when capacity is
 * unknown or a block has no usable slots.
 */
export type DayBlock = { label: string; pct: number | null };

const BLOCKS: Array<{ label: string; from: number; to: number }> = [
  { label: "5 to 8am", from: 5 * 60, to: 8 * 60 },
  { label: "8 to 11am", from: 8 * 60, to: 11 * 60 },
  { label: "11am to 2pm", from: 11 * 60, to: 14 * 60 },
  { label: "2 to 5pm", from: 14 * 60, to: 17 * 60 },
  { label: "5 to 8pm", from: 17 * 60, to: 20 * 60 },
  { label: "8 to 11pm", from: 20 * 60, to: 23 * 60 },
];

const BLOCK_MINUTES = 3 * 60;
const BLOCK_START = 5 * 60;
const BLOCK_COUNT = BLOCKS.length;

export function dayBlocks(slots: TrendSlot[], capacity: number): DayBlock[] {
  const minutes = slotMinutes(slots);
  const totals = new Array<number>(BLOCK_COUNT).fill(0);
  const counts = new Array<number>(BLOCK_COUNT).fill(0);
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    if (slot.sampleCount < MIN_SAMPLE_COUNT) continue;
    const block = Math.floor((minutes[i] - BLOCK_START) / BLOCK_MINUTES);
    if (!(block >= 0 && block < BLOCK_COUNT)) continue;
    totals[block] += slot.average;
    counts[block] += 1;
  }
  return BLOCKS.map((block, index) => {
    if (counts[index] === 0 || capacity <= 0)
      return { label: block.label, pct: null };
    const mean = totals[index] / counts[index];
    return { label: block.label, pct: Math.round((mean / capacity) * 100) };
  });
}

export type BestTimeVerdict = {
  headline: string;
  detail: string | null;
  quietWindow: TimeWindow | null;
  peakWindow: TimeWindow | null;
};

/**
 * The one-paragraph answer for today: go now, wait until X, or avoid the
 * peak. Based on the live reading when there is one, and on the typical
 * curve for the rest of the day.
 */
export function getTodayVerdict(args: {
  slots: TrendSlot[];
  nowTime: string;
  livePercentage: number | null;
  liveCount: number | null;
  estimatedCapacityValue: number;
  stale: boolean;
}): BestTimeVerdict {
  const {
    slots,
    nowTime,
    livePercentage,
    liveCount,
    estimatedCapacityValue,
    stale,
  } = args;
  const quietWindow = findTypicalWindow(slots, "quietest", {
    fromTime: nowTime,
  });
  const peakWindow = findTypicalWindow(slots, "busiest");
  const direction = typicalDirection(slots, nowTime);

  const missingHistory =
    slots.length === 0
      ? "Not enough history to identify a quiet hour."
      : null;

  if (livePercentage == null || liveCount == null) {
    return {
      headline: "No live reading right now",
      detail: missingHistory,
      quietWindow,
      peakWindow,
    };
  }

  const directionNote =
    direction === "falling"
      ? "It usually gets quieter from here."
      : direction === "rising"
        ? "It usually gets busier from here."
        : missingHistory;

  if (livePercentage < 30) {
    return {
      headline: stale ? "Quiet at last update" : "Quiet now",
      detail: directionNote,
      quietWindow,
      peakWindow,
    };
  }

  const headline =
    livePercentage <= 70
      ? stale
        ? "Moderate at last update"
        : "Moderately busy now"
      : stale
        ? "Busy at last update"
        : "Busy now";
  const nextQuiet = findNextQuietWindow(slots, {
    fromTime: nowTime,
    estimatedCapacityValue,
  });
  return {
    headline,
    detail: nextQuiet
      ? `Usually quieter from ${formatWindowRange(nextQuiet)}.`
      : directionNote,
    quietWindow,
    peakWindow,
  };
}
