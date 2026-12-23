"use server";

import {
	createTrackerGym,
	deleteTrackerGym,
	gymReadingCount,
	updateTrackerGym,
} from "@/lib/server/tracker-db";
import { requireAdminSession } from "@/lib/authz";
import { gymSchema, type GymMutationResult } from "./schema";
import { z } from "zod";

export type { GymMutationResult };

async function assertAdmin(): Promise<boolean> {
	try {
		await requireAdminSession();
		return true;
	} catch {
		return false;
	}
}

export const createGym = async (input: z.infer<typeof gymSchema>): Promise<GymMutationResult> => {
	if (!(await assertAdmin())) {
		return { success: false, message: "Unauthorized" };
	}
	const parsed = gymSchema.safeParse(input);
	if (!parsed.success) {
		return { success: false, message: "Invalid input", error: parsed.error.flatten() };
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
		return { success: true, message: "Gym created", data: { id } };
	} catch (err) {
		return {
			success: false,
			message: (err as Error)?.message || "Failed to create gym",
		};
	}
};

export const updateGym = async (
	id: string,
	input: Partial<z.infer<typeof gymSchema>>,
): Promise<GymMutationResult> => {
	if (!(await assertAdmin())) {
		return { success: false, message: "Unauthorized" };
	}
	const idParsed = z.string().min(1, "Invalid gym id").safeParse(id);
	if (!idParsed.success) {
		return { success: false, message: "Invalid gym id" };
	}
	const parsed = gymSchema.partial().safeParse(input);
	if (!parsed.success) {
		return { success: false, message: "Invalid input", error: parsed.error.flatten() };
	}

	const updates: Record<string, unknown> = {};
	if (parsed.data.name !== undefined) updates.name = parsed.data.name;
	if (parsed.data.state !== undefined) updates.state = parsed.data.state;
	if (parsed.data.areaSize !== undefined) updates.area_size = parsed.data.areaSize;
	if (parsed.data.address !== undefined) updates.address = parsed.data.address;
	if (parsed.data.postcode !== undefined) updates.postcode = parsed.data.postcode;
	if (parsed.data.active !== undefined) updates.active = parsed.data.active === 1 || parsed.data.active === true;
	if (parsed.data.timezone !== undefined) updates.timezone = parsed.data.timezone;
	if (parsed.data.latitude !== undefined) updates.latitude = parsed.data.latitude;
	if (parsed.data.longitude !== undefined) updates.longitude = parsed.data.longitude;
	if (parsed.data.squatRacks !== undefined) updates.squat_racks = parsed.data.squatRacks;

	if (Object.keys(updates).length === 0) {
		return { success: false, message: "No fields to update" };
	}

	try {
		const updated = await updateTrackerGym(idParsed.data, updates);
		if (!updated) return { success: false, message: "Gym not found" };
		return { success: true, message: "Gym updated" };
	} catch (err) {
		return {
			success: false,
			message: (err as Error)?.message || "Failed to update gym",
		};
	}
};

export const deleteGym = async (id: string): Promise<GymMutationResult> => {
	if (!(await assertAdmin())) {
		return { success: false, message: "Unauthorized" };
	}
	const idParsed = z.string().min(1, "Invalid gym id").safeParse(id);
	if (!idParsed.success) {
		return { success: false, message: "Invalid gym id" };
	}

	try {
		const depCount = await gymReadingCount(idParsed.data);
		if (depCount > 0) {
			return {
				success: false,
				message: `Cannot delete: ${depCount} historical count record(s) reference this gym. Deactivate it instead.`,
			};
		}
		const deleted = await deleteTrackerGym(idParsed.data);
		if (!deleted) return { success: false, message: "Gym not found" };
		return { success: true, message: "Gym deleted" };
	} catch (err) {
		return {
			success: false,
			message: (err as Error)?.message || "Failed to delete gym",
		};
	}
};
