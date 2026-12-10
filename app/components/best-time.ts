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
  return minute === 0 ? `${displayHour}${suffix}` : `${displayHour}:${String(minute).padStart(2, "0")}${suffix}`;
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

type ScoredWindow = TimeWindow;

/** Every contiguous one-hour window whose slots all carry enough samples. */
function scoredWindows(slots: TrendSlot[]): ScoredWindow[] {
  const usable = slots
    .filter((slot) => slot.sampleCount >= MIN_SAMPLE_COUNT)
    .sort((a, b) => slotToMinutes(a.time) - slotToMinutes(b.time));

  const windows: ScoredWindow[] = [];
  for (let i = 0; i + WINDOW_SLOTS <= usable.length; i += 1) {
    const slice = usable.slice(i, i + WINDOW_SLOTS);
    const startMinutes = slotToMinutes(slice[0].time);
    const contiguous = slice.every(
      (slot, index) => slotToMinutes(slot.time) === startMinutes + index * SLOT_MINUTES,
    );
    if (!contiguous) continue;
    const average =
      slice.reduce((total, slot) => total + slot.average, 0) / WINDOW_SLOTS;
    const sampleCount =
      slice.reduce((total, slot) => total + slot.sampleCount, 0) / WINDOW_SLOTS;
    windows.push({
      start: slice[0].time,
      end: minutesToSlot(startMinutes + WINDOW_SLOTS * SLOT_MINUTES),
      average: Math.round(average),
      sampleCount: Math.round(sampleCount),
    });
  }
  return windows;
}

/**
 * Recommendation windows only start between 5am and 11pm. Overnight slots
 * are often near zero and would make "quietest at 1am" the answer for
 * almost every gym, which is true and useless.
 */
function inRecommendationHours(window: TimeWindow): boolean {
  const start = slotToMinutes(window.start);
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
  const windows = scoredWindows(slots).filter(
    (window) =>
      inRecommendationHours(window) &&
      (!opts.fromTime || slotToMinutes(window.start) >= slotToMinutes(opts.fromTime)),
  );
  if (windows.length === 0) return null;
  return windows.reduce((best, window) =>
    kind === "quietest"
      ? window.average < best.average
        ? window
        : best
      : window.average > best.average
        ? window
        : best,
  );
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
  const windows = scoredWindows(slots).filter(
    (window) =>
      inRecommendationHours(window) &&
      slotToMinutes(window.start) >= slotToMinutes(opts.fromTime),
  );
  if (windows.length === 0) return null;

  const peak = findTypicalWindow(slots, "busiest");
  const threshold =
    opts.estimatedCapacityValue > 0
      ? opts.estimatedCapacityValue * 0.3
      : peak
        ? peak.average * 0.6
        : Number.POSITIVE_INFINITY;

  return windows.find((window) => window.average <= threshold) ?? null;
}

/** Direction of the typical curve over the next hour, for "quietening down" copy. */
export function typicalDirection(
  slots: TrendSlot[],
  fromTime: string,
): "rising" | "falling" | "steady" | null {
  const windows = scoredWindows(slots).filter(
    (window) =>
      inRecommendationHours(window) && slotToMinutes(window.start) >= slotToMinutes(fromTime),
  );
  if (windows.length < 2) return null;
  const first = windows[0].average;
  const later = windows[Math.min(4, windows.length - 1)].average;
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

export function dayBlocks(slots: TrendSlot[], capacity: number): DayBlock[] {
  return BLOCKS.map((block) => {
    const inBlock = slots.filter((slot) => {
      const minutes = slotToMinutes(slot.time);
      return minutes >= block.from && minutes < block.to && slot.sampleCount >= MIN_SAMPLE_COUNT;
    });
    if (inBlock.length === 0 || capacity <= 0) return { label: block.label, pct: null };
    const mean = inBlock.reduce((total, slot) => total + slot.average, 0) / inBlock.length;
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
  insight: string | null;
}): BestTimeVerdict {
  const { slots, nowTime, livePercentage, liveCount, estimatedCapacityValue, stale, insight } = args;
  const quietWindow = findTypicalWindow(slots, "quietest", { fromTime: nowTime });
  const peakWindow = findTypicalWindow(slots, "busiest");
  const direction = typicalDirection(slots, nowTime);

  const quietDetail = quietWindow
    ? `Usually quietest ${formatWindowRange(quietWindow)} (about ${quietWindow.average} member${quietWindow.average === 1 ? "" : "s"}).`
    : "Not enough history yet to pick a quiet hour for this weekday.";

  if (livePercentage == null || liveCount == null) {
    return {
      headline: "No live reading right now",
      detail: quietDetail,
      quietWindow,
      peakWindow,
    };
  }

  const prefix = stale ? "At the last update: " : "";
  const directionNote =
    direction === "falling"
      ? " It is usually quietening down from here."
      : direction === "rising"
        ? " It usually gets busier from here."
        : "";

  if (livePercentage < 30) {
    return {
      headline: `${prefix}Go now, it is quiet (${livePercentage}% full).`,
      detail: (insight ? `${insight}. ` : "") + quietDetail + directionNote,
      quietWindow,
      peakWindow,
    };
  }

  if (livePercentage <= 70) {
    const nextQuiet = findNextQuietWindow(slots, {
      fromTime: nowTime,
      estimatedCapacityValue,
    });
    return {
      headline: `${prefix}Manageable now (${livePercentage}% full).`,
      detail:
        (nextQuiet
          ? `Usually quieter from ${formatWindowRange(nextQuiet)}. `
          : "") + quietDetail + directionNote,
      quietWindow,
      peakWindow,
    };
  }

  const nextQuiet = findNextQuietWindow(slots, {
    fromTime: nowTime,
    estimatedCapacityValue,
  });
  return {
    headline: `${prefix}Busy now (${livePercentage}% full). Wait if you can.`,
    detail:
      (nextQuiet
        ? `Usually drops below busy from ${formatWindowRange(nextQuiet)}. `
        : "It usually stays busy for the rest of today. ") + quietDetail,
    quietWindow,
    peakWindow,
  };
}
