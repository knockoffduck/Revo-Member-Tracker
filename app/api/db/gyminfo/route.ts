import { allTrackerGyms } from "@/lib/server/tracker-db";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
	const data = await allTrackerGyms();
	if (data.length === 0) {
		return NextResponse.json({
			success: false,
			message: "No gym data found.",
		});
	}
	return NextResponse.json(data);
}
