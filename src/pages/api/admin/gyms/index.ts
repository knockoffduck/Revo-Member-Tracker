import type { APIRoute } from "astro";
import { createTrackerGym } from "../../../../lib/server/tracker-db";
import { gymSchema, type GymMutationResult } from "../../../../lib/server/gym-schema";
import { isTrustedOrigin } from "../../../../lib/auth";
import { requireAdmin } from "../../../../lib/session";

export const POST: APIRoute = async ({ request }) => {
  try {
    await requireAdmin(request.headers);
  } catch (error) {
    const status = (error as Error).message === "Forbidden" ? 403 : 401;
    return Response.json(
      { success: false, message: status === 403 ? "Forbidden" : "Unauthorized" } satisfies GymMutationResult,
      { status },
    );
  }
  if (!isTrustedOrigin(request.headers.get("origin"))) {
    return Response.json({ success: false, message: "Invalid origin" } satisfies GymMutationResult, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return Response.json({ success: false, message: "Invalid content type" } satisfies GymMutationResult, { status: 415 });
  }
  const parsed = gymSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      {
        success: false,
        message: "Invalid input",
        error: parsed.error.flatten(),
      } satisfies GymMutationResult,
      { status: 400 },
    );
  }
  try {
    const id = await createTrackerGym({
      name: parsed.data.name,
      state: parsed.data.state,
      areaSize: parsed.data.areaSize,
      address: parsed.data.address,
      postcode: parsed.data.postcode,
      active: parsed.data.active === 1 || parsed.data.active === true,
      timezone: parsed.data.timezone,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      squatRacks: parsed.data.squatRacks,
    });
    return Response.json({ success: true, message: "Gym created", data: { id } } satisfies GymMutationResult);
  } catch (error) {
    console.error("Failed to create gym", error);
    return Response.json(
      { success: false, message: "Failed to create gym" } satisfies GymMutationResult,
      { status: 500 },
    );
  }
};
