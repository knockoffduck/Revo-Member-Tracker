import type { APIRoute } from "astro";
import { snapshot, pins, detail } from "../lib/data";
export const GET: APIRoute = async ({ url }) => {
  const s = await snapshot();
  const { data, fetchedAt: now, freshness } = s;
  const id = url.searchParams.get("gym");
  if (id) {
    const gym = data.find((g) => g.gymId === id);
    if (!gym) return new Response(null, { status: 404 });
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: gym.timezone,
    }).format(now);
    const { rows, trends } = await detail(id, today);
    return Response.json(
      { gym, now, today, rows, trends, freshness },
      { headers: { "Cache-Control": "public,max-age=10" } },
    );
  }
  if (url.searchParams.has("replay")) {
    const all = pins(s);
    if (!url.searchParams.has("current"))
      return Response.json(
        { all, freshness },
        { headers: { "Cache-Control": "public,max-age=10" } },
      );
    const clocks: { time: string; date: string; zone: string }[] = [];
    const clockIndex = new Map<string, number>();
    const compact = all.map((pin) => {
      const key = pin.time + "\u0000" + pin.date + "\u0000" + pin.zone;
      let clock = clockIndex.get(key);
      if (clock === undefined) {
        clock = clocks.length;
        clocks.push({ time: pin.time, date: pin.date, zone: pin.zone });
        clockIndex.set(key, clock);
      }
      const current = pin.series[pin.series.length - 1] ?? null;
      return [
        pin.id,
        pin.closed,
        pin.series.length,
        current?.count ?? null,
        current?.percentage ?? null,
        clock,
      ];
    });
    return Response.json(
      { all: compact, clocks, freshness },
      { headers: { "Cache-Control": "public,max-age=10" } },
    );
  }
  return Response.json(
    { data, now, freshness },
    { headers: { "Cache-Control": "public,max-age=10" } },
  );
};
