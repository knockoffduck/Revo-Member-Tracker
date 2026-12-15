// The plot uses a UTC axis to display gym-local wall time, including DST gaps.
export type ChartReading = { created: string; count: number };

export function chartReadings(rows: ChartReading[], timeZone: string): ChartReading[] {
    const clock = new Intl.DateTimeFormat("en-GB", {
        timeZone, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    return rows.map(({ created, count }) => {
        const parts = Object.fromEntries(clock.formatToParts(new Date(created.replace(" ", "T")))
            .map(({ type, value }) => [type, value]));
        return {
            created: `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`,
            count,
        };
    });
}
