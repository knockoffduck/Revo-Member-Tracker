import type { APIRoute } from "astro";
import { allTrackerGyms } from "../../../lib/server/tracker-db";

export const GET: APIRoute = async () => {
  const data = await allTrackerGyms();
  if (data.length === 0) {
    return Response.json({ success: false, message: "No gym data found." }, { status: 404 });
  }
  return Response.json(data, {
    headers: { "Cache-Control": "public, max-age=10" },
  });
};
