import type { APIRoute } from "astro";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  getChartReadings,
  getGymMeta,
  getGymStats,
  resolveGymDate,
} from "../../../lib/server/gym-history";

const requestSchema = z.object({
  gym: z.string().min(1).max(150),
  date: z.iso.date(),
});

export const GET: APIRoute = async ({ request }) => {
  const url = new URL(request.url);
  const parsed = requestSchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { gym, date } = parsed.data;
  let meta;
  try {
    meta = await getGymMeta(gym);
  } catch (error) {
    console.error("Failed to load gym metadata", error);
    return new Response(null, { status: 500 });
  }
  if (!meta) return new Response(null, { status: 404 });
  if (date >= resolveGymDate(meta.timezone || "Australia/Perth").today) {
    return new Response(null, { status: 400 });
  }
  const chart = url.searchParams.get("format") === "chart";
  let body: string;
  try {
    body = JSON.stringify(
      chart
        ? await getChartReadings(gym, date, meta)
        : await getGymStats(gym, date, meta),
    );
  } catch (error) {
    console.error("Failed to load gym history", error);
    return new Response(null, { status: 500 });
  }
  const etag =
    'W/"' + createHash("sha256").update(body).digest("base64url") + '"';
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "public, max-age=60, s-maxage=60",
    ETag: etag,
  };
  if (request.headers.get("if-none-match")?.split(/,\s*/).includes(etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(body, { headers });
};
