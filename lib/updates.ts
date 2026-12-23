"use server";

import {
	createAnnouncementDb,
	getAllAnnouncementsFromDb,
	getPublishedAnnouncements,
} from "@/lib/server/tracker-db";
import { requireAdminSession } from "@/lib/authz";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const announcementSchema = z.object({
	title: z.string().trim().min(3).max(120),
	content: z.string().trim().min(10).max(10000),
	category: z.enum(["feature", "fix", "update", "event"]),
	status: z.enum(["draft", "published"]),
});

export async function getAnnouncements() {
	try {
		return await getPublishedAnnouncements();
	} catch (error) {
		console.error("Error fetching announcements:", error);
		return [];
	}
}

export async function getAllAnnouncements() {
	try {
		return await getAllAnnouncementsFromDb();
	} catch (error) {
		console.error("Error fetching all announcements:", error);
		return [];
	}
}

export async function createAnnouncement(data: {
	title: string;
	content: string;
	category: "feature" | "fix" | "update" | "event";
	status: "draft" | "published";
}) {
	await requireAdminSession();

	const validationResult = announcementSchema.safeParse(data);
	if (!validationResult.success) {
		return { success: false, error: "Invalid announcement data" };
	}

	try {
		const { title, content, category, status } = validationResult.data;
		await createAnnouncementDb({ title, content, category, status });
		revalidatePath("/updates");
		return { success: true };
	} catch (error) {
		console.error("Error creating announcement:", error);
		return { success: false, error: "Failed to create announcement" };
	}
}

export async function isAdmin() {
	try {
		await requireAdminSession();
		return true;
	} catch {
		return false;
	}
}
