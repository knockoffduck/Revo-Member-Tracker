import { expect, test } from "bun:test";
import {
  addDays,
  dateOnlyDayOfWeek,
  formatDateOnly,
} from "../src/lib/date-only";
import {
  utcClockLabel,
  utcSlotKey,
  zoneSlotTime,
} from "../src/components/gym-detail-utils";

test("date-only formatting matches calendar boundaries", () => {
  expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
  expect(addDays("2024-02-29", 1)).toBe("2024-03-01");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  expect(dateOnlyDayOfWeek("2026-12-27")).toBe(0);
  expect(formatDateOnly("2026-12-27", "weekdayDate")).toBe(
    "Sun, 27 Dec 2026",
  );
  expect(formatDateOnly("2026-12-27", "weekdayLong")).toBe("Sunday");
  expect(formatDateOnly("2026-12-27", "monthDay")).toBe("Dec 27");
});

test("timezone slot and UTC labels handle DST and space-separated timestamps", () => {
  const summer = Date.UTC(2026, 0, 15, 0, 44);
  const winter = Date.UTC(2026, 6, 15, 0, 44);
  expect(zoneSlotTime("Australia/Sydney", summer)).toBe("11:30");
  expect(zoneSlotTime("Australia/Sydney", winter)).toBe("10:30");
  expect(utcClockLabel("2026-12-27 14:07:00.000Z")).toBe("2:07 pm");
  expect(utcSlotKey("2026-12-27T14:07:00Z")).toBe("14:00");
});
