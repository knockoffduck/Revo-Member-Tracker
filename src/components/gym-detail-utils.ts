import { dateTimeFormat } from "../lib/intl-cache";
import type { TrendSlot } from "@/lib/fetchData";

export type TrendInsight = "below average" | "around average" | "above average";

function utcInstant(value: string) {
  return new Date(value.includes("T") ? value : value.replace(" ", "T"));
}

export function zoneSlotTime(
  timeZone: string,
  instant: Date | number = Date.now(),
) {
  const parts = dateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = Number(
    parts.find((part) => part.type === "minute")?.value ?? "0",
  );
  const rounded = Math.floor(minute / 15) * 15;
  return `${hour}:${String(rounded).padStart(2, "0")}`;
}

export function utcClockLabel(value: string) {
  return dateTimeFormat("en-AU", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  }).format(utcInstant(value));
}

export function utcSlotKey(value: string) {
  const wall = utcInstant(value);
  const minute = Math.floor(wall.getUTCMinutes() / 15) * 15;
  return `${String(wall.getUTCHours()).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export const getCurrentTrendSlot = (
  trendData: TrendSlot[],
  gymTimezone: string,
  referenceTime: Date | number = Date.now(),
) => {
  const slotTime = zoneSlotTime(gymTimezone, referenceTime);
  return trendData.find((slot) => slot.time === slotTime) ?? null;
};

export const getTrendInsight = ({
  currentCount,
  trendData,
  gymTimezone,
  referenceTime,
}: {
  currentCount: number | null;
  trendData: TrendSlot[];
  gymTimezone: string;
  referenceTime?: Date | number;
}): TrendInsight | null => {
  if (currentCount === null) {
    return null;
  }

  const currentSlot = getCurrentTrendSlot(
    trendData,
    gymTimezone,
    referenceTime,
  );

  if (!currentSlot) {
    return null;
  }

  const tolerance = Math.max(2, Math.ceil(currentSlot.average * 0.1));

  if (currentCount < currentSlot.average - tolerance) {
    return "below average";
  }

  if (currentCount > currentSlot.average + tolerance) {
    return "above average";
  }

  return "around average";
};
