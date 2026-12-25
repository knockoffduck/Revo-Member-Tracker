import type { APIRoute } from "astro";
import { snapshot, pins, detail } from "../lib/data";
import { safeTimeZone } from "../lib/timezone";
export const GET: APIRoute = async ({ url }) => {
  const s = await snapshot();
  const { data, fetchedAt: now, freshness } = s;
  const id = url.searchParams.get("gym");
  if (id) {
    const gym = data.find((g) => g.gymId === id);
    if (!gym) return new Response(null, { status: 404 });
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: safeTimeZone(gym.timezone),
    }).format(now);
    const { rows, trends } = await detail(id, today);
    return Response.json(
      { gym, now, today, rows, trends, freshness },
      { headers: { "Cache-Control": "public,max-age=10" } },
    );
  }
  return Response.json(
    url.searchParams.has("replay")
      ? { all: pins(s), freshness }
      : { data, now, freshness },
    { headers: { "Cache-Control": "public,max-age=10" } },
  );
};
