import type { APIRoute } from "astro";
import { z } from "zod";
import { isTrustedOrigin } from "../../lib/auth";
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
  } catch (error) {
    const status = (error as Error).message === "Forbidden" ? 403 : 401;
    return Response.json(
      { success: false, error: status === 403 ? "Forbidden" : "Unauthorized" },
      { status },
    );
  }
  if (!isTrustedOrigin(request.headers.get("origin"))) {
    return Response.json({ success: false, error: "Invalid origin" }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return Response.json({ success: false, error: "Invalid content type" }, { status: 415 });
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
