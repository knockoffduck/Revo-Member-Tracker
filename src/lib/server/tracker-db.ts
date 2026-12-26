import { Pool } from "pg";

let pool: Pool | null = null;

function getPool(): Pool {
	if (!pool) {
		if (!process.env.DATABASE_URL) {
			throw new Error("DATABASE_URL is required");
		}
		pool = new Pool({ connectionString: process.env.DATABASE_URL });
	}
	return pool;
}

export type TrackerGym = {
	id: string;
	name: string;
	state: string;
	area_size: number;
	address: string;
	postcode: number;
	active: boolean;
	timezone: string;
	longitude: number;
	latitude: number;
	Squat_Racks: number;
	last_updated: string;
};

function mapGym(row: Record<string, unknown>): TrackerGym {
	return {
		id: String(row.id),
		name: String(row.name ?? ""),
		state: String(row.state ?? ""),
		area_size: Number(row.area_size ?? 0),
		address: String(row.address ?? ""),
		postcode: Number(row.postcode ?? 0),
		active: Boolean(row.active),
		timezone: String(row.timezone ?? "Australia/Perth"),
		longitude: Number(row.longitude ?? 0),
		latitude: Number(row.latitude ?? 0),
		Squat_Racks: Number(row.squat_racks ?? 0),
		last_updated:
			row.last_updated instanceof Date
				? row.last_updated.toISOString()
				: String(row.last_updated ?? ""),
	};
}

export async function allTrackerGyms(): Promise<TrackerGym[]> {
	const result = await getPool().query(
		"SELECT id,name,state,area_size,address,postcode,active,timezone,longitude,latitude,squat_racks,last_updated FROM tracker_gym ORDER BY name",
	);
	return result.rows.map(mapGym);
}

export async function findTrackerGymByName(name: string): Promise<TrackerGym | null> {
	const result = await getPool().query(
		"SELECT id,name,state,area_size,address,postcode,active,timezone,longitude,latitude,squat_racks,last_updated FROM tracker_gym WHERE lower(name)=lower($1) ORDER BY active DESC LIMIT 1",
		[name],
	);
	return result.rows[0] ? mapGym(result.rows[0]) : null;
}

const ADMIN_GYM_SORT: Record<string, string> = {
	name: "name",
	state: "state",
	areaSize: "area_size",
	postcode: "postcode",
	squatRacks: "squat_racks",
	active: "active",
	lastUpdated: "last_updated",
};

export async function listTrackerGymsAdmin(options: {
	q?: string;
	sort?: string;
	order?: "asc" | "desc";
	limit: number;
	offset: number;
}): Promise<{ items: TrackerGym[]; total: number }> {
	const sort = ADMIN_GYM_SORT[options.sort ?? "name"] ?? "name";
	const order = options.order === "desc" ? "DESC" : "ASC";
	const limit = Math.min(Math.max(options.limit, 1), 100);
	const offset = Math.max(options.offset, 0);
	const params: unknown[] = [];
	let where = "";
	const q = (options.q ?? "").trim();
	if (q) {
		params.push(`%${q.replace(/[%_\\]/g, "\\$&")}%`);
		where = " WHERE (name ILIKE $1 OR state ILIKE $1 OR address ILIKE $1)";
	}
	const countResult = await getPool().query(
		`SELECT count(*)::int AS total FROM tracker_gym${where}`,
		params,
	);
	const rows = await getPool().query(
		`SELECT id,name,state,area_size,address,postcode,active,timezone,longitude,latitude,squat_racks,last_updated
		 FROM tracker_gym${where} ORDER BY ${sort} ${order} LIMIT ${limit} OFFSET ${offset}`,
		params,
	);
	return {
		items: rows.rows.map(mapGym),
		total: Number(countResult.rows[0]?.total ?? 0),
	};
}

function randomId(): string {
	const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
	const bytes = crypto.getRandomValues(new Uint8Array(15));
	return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export async function createTrackerGym(input: {
	name: string;
	state: string;
	areaSize: number;
	address: string;
	postcode: number;
	active: boolean;
	timezone: string;
	latitude?: number | null;
	longitude?: number | null;
	squatRacks: number;
}): Promise<string> {
	const id = randomId();
	await getPool().query(
		`INSERT INTO tracker_gym (id,name,state,area_size,address,postcode,active,timezone,longitude,latitude,squat_racks,last_updated)
		 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())`,
		[
			id,
			input.name,
			input.state,
			input.areaSize,
			input.address,
			input.postcode,
			input.active,
			input.timezone,
			input.longitude ?? 0,
			input.latitude ?? 0,
			input.squatRacks,
		],
	);
	return id;
}

const GYM_UPDATE_COLUMNS: Record<string, string> = {
	name: "name",
	state: "state",
	area_size: "area_size",
	address: "address",
	postcode: "postcode",
	active: "active",
	timezone: "timezone",
	latitude: "latitude",
	longitude: "longitude",
	squat_racks: "squat_racks",
};

export async function updateTrackerGym(
	id: string,
	updates: Record<string, unknown>,
): Promise<boolean> {
	const sets: string[] = [];
	const params: unknown[] = [id];
	for (const [key, value] of Object.entries(updates)) {
		const column = GYM_UPDATE_COLUMNS[key];
		if (!column) throw new Error(`Unknown gym field: ${key}`);
		params.push(value);
		sets.push(`${column} = $${params.length}`);
	}
	if (sets.length === 0) return false;
	sets.push("last_updated = now()");
	const result = await getPool().query(
		`UPDATE tracker_gym SET ${sets.join(", ")} WHERE id=$1`,
		params,
	);
	return (result.rowCount ?? 0) > 0;
}

export type DeleteGymResult =
	| { deleted: true }
	| { deleted: false; reason: "not_found" }
	| { deleted: false; reason: "has_readings"; count: number };

export async function deleteTrackerGym(id: string): Promise<DeleteGymResult> {
	const client = await getPool().connect();
	try {
		await client.query("BEGIN");
		// Block concurrent ingestion while checking dependencies; without a
		// foreign key on tracker_reading a plain count/delete can orphan rows.
		await client.query("LOCK TABLE tracker_reading IN SHARE MODE");
		const found = await client.query(
			"SELECT id FROM tracker_gym WHERE id=$1 FOR UPDATE",
			[id],
		);
		if (!found.rowCount) {
			await client.query("ROLLBACK");
			return { deleted: false, reason: "not_found" };
		}
		const readings = await client.query(
			"SELECT count(*)::int AS n FROM tracker_reading WHERE gym_id=$1",
			[id],
		);
		const count = Number(readings.rows[0]?.n ?? 0);
		if (count > 0) {
			await client.query("ROLLBACK");
			return { deleted: false, reason: "has_readings", count };
		}
		await client.query("DELETE FROM tracker_gym WHERE id=$1", [id]);
		await client.query("COMMIT");
		return { deleted: true };
	} catch (error) {
		await client.query("ROLLBACK").catch(() => {});
		throw error;
	} finally {
		client.release();
	}
}

export type TrackerAnnouncement = {
	id: string;
	title: string;
	content: string;
	category: "feature" | "fix" | "update" | "event";
	published_at: string | null;
	created: string;
};

function mapAnnouncement(row: Record<string, unknown>): TrackerAnnouncement {
	const stamp = (value: unknown) =>
		value == null
			? null
			: value instanceof Date
				? value.toISOString()
				: String(value);
	const created = stamp(row.created_at) ?? new Date().toISOString();
	return {
		id: String(row.id),
		title: String(row.title ?? ""),
		content: String(row.content ?? ""),
		category: (["feature", "fix", "update", "event"].includes(String(row.category))
			? String(row.category)
			: "update") as TrackerAnnouncement["category"],
		published_at: stamp(row.published_at),
		created,
	};
}

export async function getPublishedAnnouncements(): Promise<TrackerAnnouncement[]> {
	const result = await getPool().query(
		"SELECT * FROM tracker_announcement WHERE status='published' ORDER BY published_at DESC NULLS LAST, created_at DESC",
	);
	return result.rows.map(mapAnnouncement);
}

export async function announcementExists(title: string): Promise<boolean> {
	const result = await getPool().query(
		"SELECT 1 FROM tracker_announcement WHERE title=$1 LIMIT 1",
		[title],
	);
	return Boolean(result.rowCount);
}

export async function createAnnouncementDb(data: {
	title: string;
	content: string;
	category: "feature" | "fix" | "update" | "event";
	status: "draft" | "published";
}): Promise<string> {
	const slug = `${data.title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/(^-|-$)+/g, "")}-${Date.now()}`;
	const id = randomId();
	await getPool().query(
		`INSERT INTO tracker_announcement (id,title,slug,content,category,status,published_at,summary,created_at,updated_at)
		 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),now())`,
		[
			id,
			data.title,
			slug,
			data.content,
			data.category,
			data.status,
			data.status === "published" ? new Date().toISOString() : null,
			`${data.content.slice(0, 150).trim()}...`,
		],
	);
	return id;
}

export async function getTrackerDayRows(
	gymId: string,
	date: string,
	timezone: string,
	options: { percentage?: boolean; utc?: boolean } = {},
): Promise<Record<string, unknown>[]> {
	const createdAt = options.utc
		? `to_char(captured AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')`
		: `to_char(captured AT TIME ZONE $3,'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
	const percentage = options.percentage === false ? "" : ", percentage";
	const result = await getPool().query(
		`SELECT ${createdAt} AS created, members AS count${percentage}
		 FROM tracker_reading
		 WHERE gym_id=$1 AND captured >= ($2::date::timestamp AT TIME ZONE $3)
		 AND captured < (($2::date + 1)::timestamp AT TIME ZONE $3)
		 ORDER BY captured`,
		[gymId, date, timezone],
	);
	return result.rows;
}
