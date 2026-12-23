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

export async function findTrackerGymById(id: string): Promise<TrackerGym | null> {
	const result = await getPool().query(
		"SELECT id,name,state,area_size,address,postcode,active,timezone,longitude,latitude,squat_racks,last_updated FROM tracker_gym WHERE id=$1",
		[id],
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

export async function updateTrackerGym(
	id: string,
	updates: Record<string, unknown>,
): Promise<boolean> {
	const result = await getPool().query(
		`UPDATE tracker_gym SET
			name = COALESCE($2, name),
			state = COALESCE($3, state),
			area_size = COALESCE($4, area_size),
			address = COALESCE($5, address),
			postcode = COALESCE($6, postcode),
			active = COALESCE($7, active),
			timezone = COALESCE($8, timezone),
			latitude = COALESCE($9, latitude),
			longitude = COALESCE($10, longitude),
			squat_racks = COALESCE($11, squat_racks),
			last_updated = now()
		 WHERE id=$1`,
		[
			id,
			updates.name ?? null,
			updates.state ?? null,
			updates.area_size ?? null,
			updates.address ?? null,
			updates.postcode ?? null,
			updates.active ?? null,
			updates.timezone ?? null,
			updates.latitude ?? null,
			updates.longitude ?? null,
			updates.squat_racks ?? null,
		],
	);
	return (result.rowCount ?? 0) > 0;
}

export async function gymReadingCount(id: string): Promise<number> {
	const result = await getPool().query(
		"SELECT count(*)::int AS n FROM tracker_reading WHERE gym_id=$1",
		[id],
	);
	return Number(result.rows[0]?.n ?? 0);
}

export async function deleteTrackerGym(id: string): Promise<boolean> {
	const result = await getPool().query(
		"DELETE FROM tracker_gym WHERE id=$1",
		[id],
	);
	return (result.rowCount ?? 0) > 0;
}

export type TrackerAnnouncement = {
	id: string;
	title: string;
	slug: string;
	content: string;
	category: "feature" | "fix" | "update" | "event";
	status: string;
	published_at: string | null;
	publishedAt: string | null;
	summary: string;
	created: string;
	createdAt: string;
	created_at: string;
	updated_at: string;
};

function mapAnnouncement(row: Record<string, unknown>): TrackerAnnouncement {
	const stamp = (value: unknown) =>
		value == null
			? null
			: value instanceof Date
				? value.toISOString()
				: String(value);
	const created = stamp(row.created_at) ?? new Date().toISOString();
	const publishedAt = stamp(row.published_at);
	return {
		id: String(row.id),
		title: String(row.title ?? ""),
		slug: String(row.slug ?? ""),
		content: String(row.content ?? ""),
		category: (["feature", "fix", "update", "event"].includes(String(row.category))
			? String(row.category)
			: "update") as TrackerAnnouncement["category"],
		status: String(row.status ?? "draft"),
		published_at: publishedAt,
		publishedAt,
		summary: String(row.summary ?? ""),
		created,
		createdAt: created,
		created_at: created,
		updated_at: stamp(row.updated_at) ?? created,
	};
}

export async function getPublishedAnnouncements(): Promise<TrackerAnnouncement[]> {
	const result = await getPool().query(
		"SELECT * FROM tracker_announcement WHERE status='published' ORDER BY published_at DESC NULLS LAST, created_at DESC",
	);
	return result.rows.map(mapAnnouncement);
}

export async function getAllAnnouncementsFromDb(): Promise<TrackerAnnouncement[]> {
	const result = await getPool().query(
		"SELECT * FROM tracker_announcement ORDER BY created_at DESC",
	);
	return result.rows.map(mapAnnouncement);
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

export async function getLatestSnapshotFromDb(): Promise<{
	timestamp: string;
	payload: {
		timestamp: string;
		gyms: Record<string, unknown>[];
		records: Record<string, unknown>[];
	};
} | null> {
	const result = await getPool().query(
		"SELECT captured, payload FROM tracker_snapshot ORDER BY captured DESC LIMIT 1",
	);
	const row = result.rows[0];
	if (!row) return null;
	return { timestamp: String(row.captured), payload: row.payload };
}

export async function getTrackerDayRows(
	gymId: string,
	date: string,
	timezone: string,
	fields: string,
): Promise<Record<string, unknown>[]> {
	const select =
		fields === "created,count"
			? `to_char(captured AT TIME ZONE $3,'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created, members AS count`
			: `to_char(captured AT TIME ZONE $3,'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created, members AS count, percentage`;
	const result = await getPool().query(
		`SELECT ${select}
		 FROM tracker_reading
		 WHERE gym_id=$1 AND captured >= ($2::date::timestamp AT TIME ZONE $3)
		 AND captured < (($2::date + 1)::timestamp AT TIME ZONE $3)
		 ORDER BY captured`,
		[gymId, date, timezone],
	);
	return result.rows;
}

export async function getTrackerReadingRowsForGyms(
	ids: string[],
	startIso: string,
	endIso: string,
): Promise<
	Array<{
		gym_id: string;
		created: string;
		count: number;
		percentage: number | null;
	}>
> {
	if (!ids.length) return [];
	const result = await getPool().query(
		`SELECT gym_id, to_char(captured AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created,
			members AS count, percentage
		 FROM tracker_reading
		 WHERE gym_id = ANY($1::text[]) AND captured >= $2::timestamptz AND captured < $3::timestamptz
		 ORDER BY captured`,
		[ids, startIso, endIso],
	);
	return result.rows.map((row) => ({
		gym_id: String(row.gym_id),
		created: String(row.created),
		count: Number(row.count),
		percentage: row.percentage == null ? null : Number(row.percentage),
	}));
}

export async function getAllTrackerTrends(): Promise<Record<string, unknown>> {
	const result = await getPool().query("SELECT gym_id, payload FROM tracker_trends");
	const out: Record<string, unknown> = {};
	for (const row of result.rows) out[String(row.gym_id)] = row.payload;
	return out;
}

export async function getTrackerTrendsForGym(gymId: string): Promise<unknown[]> {
	const result = await getPool().query(
		"SELECT payload FROM tracker_trends WHERE gym_id=$1",
		[gymId],
	);
	return Array.isArray(result.rows[0]?.payload) ? result.rows[0].payload : [];
}
