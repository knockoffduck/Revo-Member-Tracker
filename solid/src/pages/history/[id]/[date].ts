import type { APIRoute } from "astro";
import { detail } from "../../../lib/data";
export const GET: APIRoute = async ({ params }) => {
  const { date, id } = params;
  if (!id || !date || !/^\w+$/.test(id) || !/^\d{4}-\d\d-\d\d$/.test(date))
    return new Response(null, { status: 400 });
  try {
    const { rows } = await detail(id, date);
    return Response.json(rows, {
      headers: { "Cache-Control": "public,max-age=60" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
};
