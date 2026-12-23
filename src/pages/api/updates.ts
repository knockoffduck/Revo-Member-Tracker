import type { APIRoute } from "astro";
import { z } from "zod";
import { createAnnouncementDb } from "../../lib/server/tracker-db";
import { requireAdmin } from "../../lib/session";

const announcementSchema = z.object({
  title: z.string().trim().min(3).max(120),
  content: z.string().trim().min(10).max(10000),
  category: z.enum(["feature", "fix", "update", "event"]),
  status: z.enum(["draft", "published"]),
});

export const POST: APIRoute = async ({ request }) => {
  try {
    await requireAdmin(request.headers);
  } catch {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const parsed = announcementSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ success: false, error: "Invalid announcement data" }, { status: 400 });
  }
  try {
    await createAnnouncementDb(parsed.data);
    return Response.json({ success: true });
  } catch (error) {
    console.error("Error creating announcement:", error);
    return Response.json({ success: false, error: "Failed to create announcement" }, { status: 500 });
  }
};
