import type { APIRoute } from "astro";
import { detail, DataServiceError } from "../../../lib/data";
export const GET: APIRoute = async ({ params }) => {
  const { date, id } = params;
  if (!id || !date || !/^\w+$/.test(id) || !/^\d{4}-\d\d-\d\d$/.test(date))
    return new Response(null, { status: 400 });
  const parsed = new Date(date);
  if (
    date.startsWith("0000-") ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  )
    return new Response(null, { status: 400 });
  try {
    const { rows } = await detail(id, date);
    return Response.json(rows, {
      headers: { "Cache-Control": "public,max-age=60" },
    });
  } catch (error) {
    if (error instanceof DataServiceError && [400, 404].includes(error.status))
      return new Response(null, { status: error.status });
    return new Response(null, { status: 503 });
  }
};
