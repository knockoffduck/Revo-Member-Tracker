const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export type DateOnlyStyle =
  | "monthDay"
  | "dayMonthYear"
  | "weekdayDate"
  | "weekdayLong"
  | "weekdayShort";

function parseDateOnly(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function dateOnlyDayOfWeek(value: string) {
  return parseDateOnly(value).getUTCDay();
}

export function addDays(value: string, delta: number) {
  const date = parseDateOnly(value);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function formatDateOnly(value: string, style: DateOnlyStyle) {
  const date = parseDateOnly(value);
  const year = date.getUTCFullYear();
  const month = MONTHS[date.getUTCMonth()];
  const day = date.getUTCDate();
  const weekday = date.getUTCDay();
  switch (style) {
    case "monthDay":
      return `${month} ${day}`;
    case "dayMonthYear":
      return `${day} ${month} ${year}`;
    case "weekdayDate":
      return `${WEEKDAYS[weekday]}, ${day} ${month} ${year}`;
    case "weekdayLong":
      return WEEKDAYS_LONG[weekday];
    case "weekdayShort":
      return WEEKDAYS[weekday];
  }
}
