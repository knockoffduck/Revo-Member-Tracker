import type { APIRoute } from "astro";
import { allTrackerGyms } from "../../../lib/server/tracker-db";

export const GET: APIRoute = async () => {
  const data = await allTrackerGyms();
  if (data.length === 0) {
    return Response.json({ success: false, message: "No gym data found." });
  }
  return Response.json(data);
};
