import { expect, test } from "bun:test";
import {
  dayBlocks,
  estimatedCapacity,
  findNextQuietWindow,
  findTypicalWindow,
  formatSlotTime,
  formatWindowRange,
  getTodayVerdict,
  typicalDirection,
} from "../src/components/best-time";

const slot = (time, average, sampleCount = 10) => ({
  time,
  average,
  sampleCount,
});

/** Dense 96-slot day: average cycles 0..23 slots, all sampleCounts 10. */
function denseDay() {
  const out = [];
  for (let i = 0; i < 96; i += 1) {
    const hour = Math.floor(i / 4);
    const minute = (i % 4) * 15;
    out.push(
      slot(
        `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
        i % 24,
        10,
      ),
    );
  }
  return out;
}

/** Dense day with quiet tail at 19:00 and peak at 20:00 for verdict tests. */
function verdictDay() {
  const out = [];
  for (let i = 0; i < 96; i += 1) {
    const hour = Math.floor(i / 4);
    const minute = (i % 4) * 15;
    const average =
      hour === 5 ? 5 : hour === 19 ? 2 : hour >= 20 ? 40 : 30;
    out.push(
      slot(
        `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
        average,
        10,
      ),
    );
  }
  return out;
}

test("findTypicalWindow finds contiguous one-hour windows and ignores gaps", () => {
  const slots = [
    slot("05:00", 10, 10),
    slot("05:15", 12, 10),
    slot("05:30", 14, 10),
    slot("05:45", 16, 10),
    // gap at 06:00
    slot("06:15", 40, 10),
    slot("06:30", 40, 10),
    slot("06:45", 40, 10),
    slot("07:00", 40, 10),
  ];
  expect(findTypicalWindow(slots, "quietest")).toEqual({
    start: "05:00",
    end: "06:00",
    average: 13,
    sampleCount: 10,
  });
  expect(findTypicalWindow(slots, "busiest")).toEqual({
    start: "06:15",
    end: "07:15",
    average: 40,
    sampleCount: 10,
  });
});

test("sampleCount threshold excludes thin slots and breaks windows", () => {
  const thinMiddle = [
    slot("05:00", 5, 10),
    slot("05:15", 5, 4),
    slot("05:30", 5, 10),
    slot("05:45", 5, 10),
    slot("06:00", 5, 10),
    slot("06:15", 5, 10),
    slot("06:30", 5, 10),
  ];
  expect(findTypicalWindow(thinMiddle, "quietest")).toEqual({
    start: "05:30",
    end: "06:30",
    average: 5,
    sampleCount: 10,
  });

  const exactThreshold = [
    slot("05:00", 10, 5),
    slot("05:15", 12, 5),
    slot("05:30", 14, 5),
    slot("05:45", 16, 5),
  ];
  expect(findTypicalWindow(exactThreshold, "quietest")).toEqual({
    start: "05:00",
    end: "06:00",
    average: 13,
    sampleCount: 5,
  });

  const oneBelow = [
    slot("05:00", 10, 5),
    slot("05:15", 12, 4),
    slot("05:30", 14, 5),
    slot("05:45", 16, 5),
  ];
  expect(findTypicalWindow(oneBelow, "quietest")).toBeNull();
});

test("recommendation hours include 05:00 starts and exclude 23:00 starts", () => {
  const slots = [
    slot("04:45", 1, 10),
    slot("05:00", 5, 10),
    slot("05:15", 5, 10),
    slot("05:30", 5, 10),
    slot("05:45", 5, 10),
    slot("22:45", 20, 10),
    slot("23:00", 20, 10),
    slot("23:15", 20, 10),
    slot("23:30", 20, 10),
    slot("23:45", 20, 10),
  ];
  // 04:45 window would be quieter but starts before 5am.
  expect(findTypicalWindow(slots, "quietest")).toEqual({
    start: "05:00",
    end: "06:00",
    average: 5,
    sampleCount: 10,
  });
  expect(findTypicalWindow(slots, "busiest")).toEqual({
    start: "22:45",
    end: "23:45",
    average: 20,
    sampleCount: 10,
  });
  // 23:00 window ends at 24:00 but is outside recommendation hours.
  expect(findTypicalWindow(slots, "busiest", { fromTime: "23:00" })).toBeNull();
  expect(findTypicalWindow(slots, "busiest", { fromTime: "22:45" })).toEqual({
    start: "22:45",
    end: "23:45",
    average: 20,
    sampleCount: 10,
  });
});

test("fromTime filters windows starting at or after the given time", () => {
  const slots = [
    slot("05:00", 5, 10),
    slot("05:15", 5, 10),
    slot("05:30", 5, 10),
    slot("05:45", 5, 10),
    slot("06:00", 8, 10),
    slot("06:15", 8, 10),
    slot("06:30", 8, 10),
    slot("06:45", 8, 10),
  ];
  expect(findTypicalWindow(slots, "quietest", { fromTime: "05:00" })).toEqual({
    start: "05:00",
    end: "06:00",
    average: 5,
    sampleCount: 10,
  });
  expect(findTypicalWindow(slots, "quietest", { fromTime: "05:15" })).toEqual({
    start: "05:15",
    end: "06:15",
    average: 6,
    sampleCount: 10,
  });
  expect(findTypicalWindow(slots, "quietest", { fromTime: "05:01" })).toEqual({
    start: "05:15",
    end: "06:15",
    average: 6,
    sampleCount: 10,
  });
  expect(findTypicalWindow(slots, "quietest", { fromTime: "06:01" })).toBeNull();
});

test("ties keep the earliest window and unsorted input sorts first", () => {
  const unsorted = [
    slot("07:00", 10, 10),
    slot("07:15", 10, 10),
    slot("07:30", 10, 10),
    slot("07:45", 10, 10),
    slot("05:45", 10, 10),
    slot("05:30", 10, 10),
    slot("05:15", 10, 10),
    slot("05:00", 10, 10),
    slot("09:00", 10, 10),
    slot("09:15", 10, 10),
    slot("09:30", 10, 10),
    slot("09:45", 10, 10),
  ];
  expect(findTypicalWindow(unsorted, "quietest")).toEqual({
    start: "05:00",
    end: "06:00",
    average: 10,
    sampleCount: 10,
  });
  expect(findTypicalWindow(unsorted, "busiest")).toEqual({
    start: "05:00",
    end: "06:00",
    average: 10,
    sampleCount: 10,
  });
});

test("empty and sparse arrays yield null results and empty blocks", () => {
  expect(findTypicalWindow([], "quietest")).toBeNull();
  expect(findTypicalWindow([], "busiest")).toBeNull();
  expect(
    findNextQuietWindow([], { fromTime: "05:00", estimatedCapacityValue: 100 }),
  ).toBeNull();
  expect(typicalDirection([], "05:00")).toBeNull();
  expect(dayBlocks([], 100)).toEqual(
    [5, 8, 11, 14, 17, 20].map((hour) => ({
      label:
        hour === 5
          ? "5 to 8am"
          : hour === 8
            ? "8 to 11am"
            : hour === 11
              ? "11am to 2pm"
              : hour === 14
                ? "2 to 5pm"
                : hour === 17
                  ? "5 to 8pm"
                  : "8 to 11pm",
      pct: null,
    })),
  );

  const sparse = [
    slot("05:00", 10, 4),
    slot("05:15", 10, 4),
    slot("05:30", 10, 4),
    slot("05:45", 10, 4),
  ];
  expect(findTypicalWindow(sparse, "quietest")).toBeNull();
  expect(typicalDirection(sparse, "05:00")).toBeNull();
  expect(dayBlocks(sparse, 100).every((block) => block.pct === null)).toBe(
    true,
  );
});

test("formatWindowRange handles shared and differing meridiem plus 24:00", () => {
  expect(
    formatWindowRange({
      start: "14:30",
      end: "15:30",
      average: 0,
      sampleCount: 0,
    }),
  ).toBe("2:30 to 3:30pm");
  expect(
    formatWindowRange({
      start: "11:00",
      end: "12:00",
      average: 0,
      sampleCount: 0,
    }),
  ).toBe("11am to 12pm");
  expect(
    formatWindowRange({
      start: "23:00",
      end: "24:00",
      average: 0,
      sampleCount: 0,
    }),
  ).toBe("11pm to 12am");
  expect(formatSlotTime("00:00")).toBe("12am");
  expect(formatSlotTime("24:00")).toBe("12pm");
  expect(estimatedCapacity(1050)).toBe(210);
  expect(estimatedCapacity(0)).toBe(0);
});

test("dayBlocks matches boundaries, rounding, capacity and unusable slots", () => {
  const slots = [
    slot("04:59", 90, 10),
    slot("05:00", 10, 10),
    slot("07:45", 21, 10),
    slot("08:00", 15, 10),
    slot("08:15", 15, 4),
    slot("11:00", 20, 10),
    slot("14:00", 30, 10),
    slot("17:00", 40, 10),
    slot("20:00", 50, 10),
    slot("22:45", 70, 10),
    slot("23:00", 90, 10),
  ];
  // block0 mean 15.5 -> 15.5/200*100 = 7.75 -> 8
  // block1 mean 15 -> 7.5 -> 8
  // block2 mean 20 -> 10
  // block3 mean 30 -> 15
  // block4 mean 40 -> 20
  // block5 mean 60 -> 30
  expect(dayBlocks(slots, 200)).toEqual([
    { label: "5 to 8am", pct: 8 },
    { label: "8 to 11am", pct: 8 },
    { label: "11am to 2pm", pct: 10 },
    { label: "2 to 5pm", pct: 15 },
    { label: "5 to 8pm", pct: 20 },
    { label: "8 to 11pm", pct: 30 },
  ]);
  expect(dayBlocks(slots, 0).every((block) => block.pct === null)).toBe(true);
  expect(dayBlocks(slots, -1).every((block) => block.pct === null)).toBe(true);
  // Empty block stays null even when capacity is known.
  expect(dayBlocks(slots, 200)[0].pct).toBe(8);
  expect(
    dayBlocks([slot("05:00", 10, 10)], 200).filter(
      (block) => block.pct !== null,
    ),
  ).toEqual([{ label: "5 to 8am", pct: 5 }]);
});

test("typicalDirection reports rising, falling, steady and too few windows", () => {
  const make = (averages) =>
    averages.map((average, i) =>
      slot(
        `${String(5 + Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`,
        average,
        10,
      ),
    );
  const rising = make([
    10, 10, 10, 10, 15, 15, 15, 15, 20, 20, 20, 20, 25, 25, 25, 25,
  ]);
  expect(typicalDirection(rising, "05:00")).toBe("rising");
  const falling = make([
    40, 40, 40, 40, 30, 30, 30, 30, 20, 20, 20, 20, 10, 10, 10, 10,
  ]);
  expect(typicalDirection(falling, "05:00")).toBe("falling");
  const steady = make([
    10, 10, 10, 10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10,
  ]);
  expect(typicalDirection(steady, "05:00")).toBe("steady");
  const singleWindow = make([10, 10, 10, 10]);
  expect(typicalDirection(singleWindow, "05:00")).toBeNull();
  expect(typicalDirection(rising, "08:01")).toBeNull();
});

test("getTodayVerdict covers quiet, moderate, busy, stale and next quiet", () => {
  const slots = verdictDay();
  const base = {
    slots,
    nowTime: "14:00",
    estimatedCapacityValue: 210,
    stale: false,
  };
  const quietWindow = {
    start: "19:00",
    end: "20:00",
    average: 2,
    sampleCount: 10,
  };
  const peakWindow = {
    start: "20:00",
    end: "21:00",
    average: 40,
    sampleCount: 10,
  };

  expect(
    getTodayVerdict({
      ...base,
      livePercentage: 10,
      liveCount: 21,
    }),
  ).toEqual({
    headline: "Quiet now",
    detail: null,
    quietWindow,
    peakWindow,
  });

  expect(
    getTodayVerdict({
      ...base,
      livePercentage: 10,
      liveCount: 21,
      stale: true,
    }),
  ).toEqual({
    headline: "Quiet at last update",
    detail: null,
    quietWindow,
    peakWindow,
  });

  expect(
    getTodayVerdict({
      ...base,
      livePercentage: 55,
      liveCount: 115,
    }),
  ).toEqual({
    headline: "Moderately busy now",
    detail: "Usually quieter from 2 to 3pm.",
    quietWindow,
    peakWindow,
  });

  expect(
    getTodayVerdict({
      ...base,
      livePercentage: 55,
      liveCount: 115,
      stale: true,
    }),
  ).toEqual({
    headline: "Moderate at last update",
    detail: "Usually quieter from 2 to 3pm.",
    quietWindow,
    peakWindow,
  });

  expect(
    getTodayVerdict({
      ...base,
      livePercentage: 85,
      liveCount: 180,
    }),
  ).toEqual({
    headline: "Busy now",
    detail: "Usually quieter from 2 to 3pm.",
    quietWindow,
    peakWindow,
  });

  expect(
    getTodayVerdict({
      ...base,
      livePercentage: 85,
      liveCount: 180,
      stale: true,
    }),
  ).toEqual({
    headline: "Busy at last update",
    detail: "Usually quieter from 2 to 3pm.",
    quietWindow,
    peakWindow,
  });

  // Capacity too small for any window to qualify as "next quiet".
  expect(
    getTodayVerdict({
      ...base,
      livePercentage: 85,
      liveCount: 180,
      estimatedCapacityValue: 1,
    }),
  ).toEqual({
    headline: "Busy now",
    detail: null,
    quietWindow,
    peakWindow,
  });

  expect(
    getTodayVerdict({
      ...base,
      livePercentage: null,
      liveCount: null,
      stale: true,
    }),
  ).toEqual({
    headline: "No live reading right now",
    detail: null,
    quietWindow,
    peakWindow,
  });

  // Missing history and missing live reading surface the history message.
  const missing = getTodayVerdict({
    slots: [],
    nowTime: "14:00",
    livePercentage: null,
    liveCount: 0,
    estimatedCapacityValue: 210,
    stale: false,
  });
  expect(missing).toEqual({
    headline: "No live reading right now",
    detail: "Not enough history to identify a quiet hour.",
    quietWindow: null,
    peakWindow: null,
  });

  const missingBusy = getTodayVerdict({
    slots: [],
    nowTime: "14:00",
    livePercentage: 85,
    liveCount: 180,
    estimatedCapacityValue: 210,
    stale: false,
  });
  expect(missingBusy).toEqual({
    headline: "Busy now",
    detail: "Not enough history to identify a quiet hour.",
    quietWindow: null,
    peakWindow: null,
  });
});

test("dense 96-slot day matches expected windows, blocks and verdict", () => {
  const slots = denseDay();
  expect(findTypicalWindow(slots, "quietest")).toEqual({
    start: "06:00",
    end: "07:00",
    average: 2,
    sampleCount: 10,
  });
  expect(findTypicalWindow(slots, "busiest")).toEqual({
    start: "05:00",
    end: "06:00",
    average: 22,
    sampleCount: 10,
  });
  expect(dayBlocks(slots, 100)).toEqual([
    { label: "5 to 8am", pct: 10 },
    { label: "8 to 11am", pct: 14 },
    { label: "11am to 2pm", pct: 10 },
    { label: "2 to 5pm", pct: 14 },
    { label: "5 to 8pm", pct: 10 },
    { label: "8 to 11pm", pct: 14 },
  ]);
  expect(typicalDirection(slots, "14:00")).toBe("rising");
  expect(
    findNextQuietWindow(slots, {
      fromTime: "14:00",
      estimatedCapacityValue: 100,
    }),
  ).toEqual({
    start: "14:00",
    end: "15:00",
    average: 10,
    sampleCount: 10,
  });
  expect(
    getTodayVerdict({
      slots,
      nowTime: "14:00",
      livePercentage: 50,
      liveCount: 50,
      estimatedCapacityValue: 100,
      stale: false,
    }),
  ).toEqual({
    headline: "Moderately busy now",
    detail: "Usually quieter from 2 to 3pm.",
    quietWindow: {
      start: "18:00",
      end: "19:00",
      average: 2,
      sampleCount: 10,
    },
    peakWindow: {
      start: "05:00",
      end: "06:00",
      average: 22,
      sampleCount: 10,
    },
  });
});
