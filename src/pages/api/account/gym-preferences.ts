import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../../db";
import { user } from "../../../db/schema";
import { isTrustedOrigin } from "../../../lib/auth";
import { getCurrentUser } from "../../../lib/session";
import { snapshot } from "../../../lib/data";

const headers = { "Cache-Control": "private, no-store" };

export const GET: APIRoute = async ({ request }) => {
  const current = await getCurrentUser(request.headers);
  return Response.json(
    current
      ? [{ GymPreferences: current.gymPreferences }]
      : { success: false, message: "User not authenticated" },
    { headers },
  );
};

export const POST: APIRoute = async ({ request }) => {
  if (
    !isTrustedOrigin(request.headers.get("origin")) ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return new Response(null, { status: 403 });
  const current = await getCurrentUser(request.headers);
  if (!current) return new Response(null, { status: 401 });
  const parsed = z
    .array(z.string().min(1).max(120))
    .max(20)
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  let names: Set<string>;
  try {
    names = new Set((await snapshot()).data.map((gym) => gym.gymName));
  } catch {
    return new Response(null, { status: 503 });
  }
  if (
    parsed.data.some(
      (name) => !names.has(name) && !current.gymPreferences.includes(name),
    )
  )
    return new Response(null, { status: 400 });
  await db
    .update(user)
    .set({ gymPreferences: parsed.data })
    .where(eq(user.id, current.id));
  return Response.json({ success: true }, { headers });
};
