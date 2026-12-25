import { safeTimeZone } from "./timezone";

// Reviewed 12 Dec 2026 against https://revofitness.com.au/gyms/{slug}/.
// Only "Opening hours" restrict member access. "Staffed hours" do not.
// Knox's title mentions 24/7, but the club's Opening hours section lists these times.
// Pitt St lists both schedules. Use the longer member hours.
import { dateTimeFormat } from "./intl-cache";

type Hours = readonly [open: number, close: number];
type Week = readonly [monThu: Hours, fri: Hours, sat: Hours, sun: Hours];

const schedules = new Map<string, Week>([
  [
    "Chadstone",
    [
      [5, 22],
      [5, 21],
      [7, 19],
      [7, 19],
    ],
  ],
  [
    "Southland",
    [
      [6, 21],
      [6, 19],
      [7, 16],
      [8, 16],
    ],
  ],
  [
    "Pitt St",
    [
      [6, 21.5],
      [6, 19],
      [6, 16],
      [6, 16],
    ],
  ],
  [
    "Knox",
    [
      [9, 20],
      [9, 16],
      [9, 13],
      [9, 13],
    ],
  ],
]);

function clock(hour: number) {
  return (
    (Math.floor(hour) % 12 || 12) +
    (hour % 1 ? ":30" : "") +
    (hour < 12 ? "am" : "pm")
  );
}

// Unknown schedules remain visible. Never infer a closure from a zero count.
export function gymAccess(
  gym: { gymName: string; timezone: string },
  now: number,
) {
  const { gymName } = gym;
  const week = schedules.get(gymName);
  if (!week) return null;

  const parts = dateTimeFormat("en-GB", {
    timeZone: safeTimeZone(gym.timezone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (field: string) =>
    Number(parts.find((p) => p.type === field)?.value);
  const day = Date.UTC(value("year"), value("month") - 1, value("day"));
  const hour = value("hour") + value("minute") / 60;
  const weekday = new Date(day).getUTCDay();
  const [open, close] = week[weekday === 0 ? 3 : Math.max(0, weekday - 4)];
  const closed = hour < open || hour >= close;
  return {
    closed,
    label:
      (closed ? "Closed" : "Open") +
      " · Today " +
      clock(open) +
      "–" +
      clock(close) +
      " local",
  };
}
