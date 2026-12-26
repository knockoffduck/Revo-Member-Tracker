import type { APIRoute } from "astro";
import {
  deleteTrackerGym,
  updateTrackerGym,
} from "../../../../lib/server/tracker-db";
import {
  gymSchema,
  gymUpdateSchema,
  type GymMutationResult,
} from "../../../../lib/server/gym-schema";
import { isTrustedOrigin } from "../../../../lib/auth";
import { requireAdmin } from "../../../../lib/session";

async function assertAdmin(request: Request) {
  try {
    await requireAdmin(request.headers);
    return;
  } catch (error) {
    const status = (error as Error).message === "Forbidden" ? 403 : 401;
    return Response.json(
      { success: false, message: status === 403 ? "Forbidden" : "Unauthorized" },
      { status },
    );
  }
}

function assertTrustedRequest(request: Request) {
  if (!isTrustedOrigin(request.headers.get("origin"))) {
    return Response.json({ success: false, message: "Invalid origin" }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return Response.json({ success: false, message: "Invalid content type" }, { status: 415 });
  }
}

export const PATCH: APIRoute = async ({ request, params }) => {
  const authFailure = await assertAdmin(request);
  if (authFailure) return authFailure;
  const trustFailure = assertTrustedRequest(request);
  if (trustFailure) return trustFailure;
  const idParsed = gymSchema.shape.name.safeParse(params.id);
  if (!idParsed.success) {
    return Response.json({ success: false, message: "Invalid gym id" }, { status: 400 });
  }
  const parsed = gymUpdateSchema.safeParse(await request.json().catch(() => null));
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
  } catch (error) {
    console.error("Failed to update gym", error);
    return Response.json(
      { success: false, message: "Failed to update gym" },
      { status: 500 },
    );
  }
};

export const DELETE: APIRoute = async ({ request, params }) => {
  const authFailure = await assertAdmin(request);
  if (authFailure) return authFailure;
  if (!isTrustedOrigin(request.headers.get("origin"))) {
    return Response.json({ success: false, message: "Invalid origin" }, { status: 403 });
  }
  const idParsed = gymSchema.shape.name.safeParse(params.id);
  if (!idParsed.success) {
    return Response.json({ success: false, message: "Invalid gym id" }, { status: 400 });
  }
  try {
    const result = await deleteTrackerGym(idParsed.data);
    if (result.deleted) {
      return Response.json({ success: true, message: "Gym deleted" } satisfies GymMutationResult);
    }
    if (result.reason === "not_found") {
      return Response.json({ success: false, message: "Gym not found" }, { status: 404 });
    }
    return Response.json(
      {
        success: false,
        message: `Cannot delete: ${result.count} historical count record(s) reference this gym. Deactivate it instead.`,
      },
      { status: 409 },
    );
  } catch (error) {
    console.error("Failed to delete gym", error);
    return Response.json(
      { success: false, message: "Failed to delete gym" },
      { status: 500 },
    );
  }
};
