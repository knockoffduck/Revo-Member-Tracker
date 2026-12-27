import type { APIRoute } from "astro";
import { snapshot, pins, detail } from "../lib/data";
import { safeTimeZone } from "../lib/timezone";
import { jsonHash } from "../lib/server/hash";
import { dateTimeFormat } from "../lib/intl-cache";
export const GET: APIRoute = async ({ url }) => {
  const s = await snapshot();
  const { data, fetchedAt: now, freshness } = s;
  const id = url.searchParams.get("gym");
  if (id) {
    const gym = data.find((g) => g.gymId === id);
    if (!gym) return new Response(null, { status: 404 });
    const today = dateTimeFormat("sv-SE", {
      timeZone: safeTimeZone(gym.timezone),
    }).format(now);
    const { rows, trends } = await detail(id, today);
    const trendsHash = jsonHash(trends);
    const rowsHash = jsonHash(rows);
    const rowsUnchanged = url.searchParams.get("rowsHash") === rowsHash;
    const trendsUnchanged = url.searchParams.get("trendsHash") === trendsHash;
    return Response.json(
      {
        gym,
        now,
        today,
        ...(rowsUnchanged ? {} : { rows }),
        ...(trendsUnchanged ? {} : { trends }),
        freshness,
        rowsHash,
        trendsHash,
      },
      { headers: { "Cache-Control": "public,max-age=10" } },
    );
  }
  if (url.searchParams.has("compact")) {
    const since = url.searchParams.get("since");
    if (since && since === s.timestamp) {
      return Response.json(
        { changed: false, now, freshness },
        { headers: { "Cache-Control": "public,max-age=10" } },
      );
    }
    return Response.json(
      {
        changed: true,
        now,
        freshness,
        timestamp: s.timestamp,
        data: data.map((gym) => [gym.gymId, gym.count, gym.percentage]),
      },
      { headers: { "Cache-Control": "public,max-age=10" } },
    );
  }
  if (url.searchParams.has("replay")) {
    if (!url.searchParams.has("current")) {
      const all = pins(s);
      return Response.json(
        { all, freshness },
        { headers: { "Cache-Control": "public,max-age=10" } },
      );
    }
    if (url.searchParams.get("since") === s.timestamp) {
      return Response.json(
        { changed: false, now, freshness },
        { headers: { "Cache-Control": "public,max-age=10" } },
      );
    }
    const all = pins(s);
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
