import { getCurrentUser } from "@/lib/current-user";
import { db } from "@/app/db/database";
import { user } from "@/app/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";

const headers = { "Cache-Control": "private, no-store" };
export async function GET() {
  const current = await getCurrentUser();
  return Response.json(
    current
      ? [{ GymPreferences: current.gymPreferences }]
      : { success: false, message: "User not authenticated" },
    { headers },
  );
}

export async function POST(request: Request) {
  const origin = process.env.BETTER_AUTH_URL;
  const caller = request.headers.get("origin");
  const trusted = process.env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",") ?? [];
  if (
    !origin ||
    !caller ||
    (caller !== new URL(origin).origin && !trusted.includes(caller)) ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return new Response(null, { status: 403 });
  const current = await getCurrentUser();
  if (!current) return new Response(null, { status: 401 });
  const parsed = z
    .array(z.string().min(1).max(120))
    .max(20)
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const response = await fetch(
    (process.env.DATA_API || "http://127.0.0.1:4111") + "/snapshot",
    { cache: "no-store", signal: AbortSignal.timeout(4000) },
  );
  if (!response.ok) return new Response(null, { status: 503 });
  const names = new Set(
    (await response.json()).gyms.map((gym: { name: string }) => gym.name),
  );
  if (parsed.data.some((name) => !names.has(name)))
    return new Response(null, { status: 400 });
  await db
    .update(user)
    .set({ gymPreferences: parsed.data })
    .where(eq(user.id, current.id));
  return Response.json({ success: true }, { headers });
}
