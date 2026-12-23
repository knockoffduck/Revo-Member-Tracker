import type { APIRoute } from "astro";
import {
  deleteTrackerGym,
  gymReadingCount,
  updateTrackerGym,
} from "../../../../lib/server/tracker-db";
import { gymSchema, type GymMutationResult } from "../../../../lib/server/gym-schema";
import { requireAdmin } from "../../../../lib/session";

async function assertAdmin(request: Request) {
  try {
    await requireAdmin(request.headers);
    return true;
  } catch {
    return false;
  }
}

export const PATCH: APIRoute = async ({ request, params }) => {
  if (!(await assertAdmin(request))) {
    return Response.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  const idParsed = gymSchema.shape.name.safeParse(params.id);
  if (!idParsed.success) {
    return Response.json({ success: false, message: "Invalid gym id" }, { status: 400 });
  }
  const parsed = gymSchema.partial().safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { success: false, message: "Invalid input", error: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const updates: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.state !== undefined) updates.state = parsed.data.state;
  if (parsed.data.areaSize !== undefined) updates.area_size = parsed.data.areaSize;
  if (parsed.data.address !== undefined) updates.address = parsed.data.address;
  if (parsed.data.postcode !== undefined) updates.postcode = parsed.data.postcode;
  if (parsed.data.active !== undefined)
    updates.active = parsed.data.active === 1 || parsed.data.active === true;
  if (parsed.data.timezone !== undefined) updates.timezone = parsed.data.timezone;
  if (parsed.data.latitude !== undefined) updates.latitude = parsed.data.latitude;
  if (parsed.data.longitude !== undefined) updates.longitude = parsed.data.longitude;
  if (parsed.data.squatRacks !== undefined) updates.squat_racks = parsed.data.squatRacks;
  if (Object.keys(updates).length === 0) {
    return Response.json({ success: false, message: "No fields to update" }, { status: 400 });
  }
  try {
    const updated = await updateTrackerGym(idParsed.data, updates);
    if (!updated) return Response.json({ success: false, message: "Gym not found" }, { status: 404 });
    return Response.json({ success: true, message: "Gym updated" } satisfies GymMutationResult);
  } catch (err) {
    return Response.json(
      { success: false, message: (err as Error)?.message || "Failed to update gym" },
      { status: 500 },
    );
  }
};

export const DELETE: APIRoute = async ({ request, params }) => {
  if (!(await assertAdmin(request))) {
    return Response.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  const id = params.id;
  if (!id) {
    return Response.json({ success: false, message: "Invalid gym id" }, { status: 400 });
  }
  try {
    const depCount = await gymReadingCount(id);
    if (depCount > 0) {
      return Response.json({
        success: false,
        message: `Cannot delete: ${depCount} historical count record(s) reference this gym. Deactivate it instead.`,
      });
    }
    const deleted = await deleteTrackerGym(id);
    if (!deleted) return Response.json({ success: false, message: "Gym not found" }, { status: 404 });
    return Response.json({ success: true, message: "Gym deleted" } satisfies GymMutationResult);
  } catch (err) {
    return Response.json(
      { success: false, message: (err as Error)?.message || "Failed to delete gym" },
      { status: 500 },
    );
  }
};
