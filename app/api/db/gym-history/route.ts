import { z } from "zod";
import { getGymMeta, getGymStats, resolveGymDate } from "@/lib/fetchData";

const requestSchema = z.object({ gym: z.string().min(1).max(150), date: z.iso.date() });

export async function GET(request: Request) {
  const parsed = requestSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { gym, date } = parsed.data;
  const meta = await getGymMeta(gym);
  if (!meta) return new Response(null, { status: 404 });
  if (date >= resolveGymDate(meta.timezone || "Australia/Perth").today) {
    return new Response(null, { status: 400 });
  }
  return Response.json(await getGymStats(gym, date, meta));
}
