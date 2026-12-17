import { asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/app/db/database";
import { user, session } from "@/app/db/schema";

const changes = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    email: z.string().trim().email().toLowerCase().optional(),
    isAdmin: z.union([z.boolean(), z.literal(0), z.literal(1)]).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

function error(message: string, status: number) {
  return Response.json({ success: false, error: message }, { status });
}

export async function manageUsers(request: Request, target: URL) {
  const params = target.searchParams;
  if (request.method === "GET" && target.pathname === "/admin/users") {
    const limit = Math.min(
      200,
      Math.max(1, parseInt(params.get("limit") || "", 10) || 25),
    );
    const offset = Math.max(0, parseInt(params.get("offset") || "", 10) || 0);
    const q = params.get("q")?.trim();
    const filter = q
      ? or(ilike(user.name, `%${q}%`), ilike(user.email, `%${q}%`))
      : undefined;
    const order = params.get("order") === "asc" ? asc : desc;
    const sort = params.get("sort");
    const column =
      sort === "name"
        ? user.name
        : sort === "email"
          ? user.email
          : user.createdAt;
    const [users, [page]] = await Promise.all([
      db
        .select()
        .from(user)
        .where(filter)
        .orderBy(order(column), user.id)
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(user).where(filter),
    ]);
    return Response.json(
      {
        success: true,
        data: { users, pagination: { limit, offset, total: page.total } },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const id = target.pathname.match(/^\/admin\/users\/([^/]+)$/)?.[1];
  if (!id || !["PATCH", "DELETE"].includes(request.method))
    return error("Invalid user action", 400);
  if (
    request.headers.get("origin") !==
    new URL(process.env.BETTER_AUTH_URL!).origin
  )
    return error("Invalid origin", 403);
  const remove = request.method === "DELETE";
  const parsed = remove
    ? undefined
    : changes.safeParse(await request.json().catch(() => null));
  if (parsed && !parsed.success) return error("Invalid account fields", 400);
  const patch = parsed?.data;
  return db.transaction(async (tx) => {
    // Serialize administrator changes so concurrent requests cannot remove the last one.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(854122)`);
    const [current] = await tx
      .select()
      .from(user)
      .where(eq(user.id, id))
      .for("update");
    if (!current) return error("Account not found", 404);
    const isAdmin =
      patch?.isAdmin === undefined ? current.isAdmin : Boolean(patch.isAdmin);
    if (current.isAdmin && (remove || !isAdmin)) {
      const [admins] = await tx
        .select({ n: count() })
        .from(user)
        .where(eq(user.isAdmin, true));
      if (admins.n <= 1)
        return error("Cannot remove the last administrator", 400);
    }
    if (remove) {
      await tx.delete(user).where(eq(user.id, id));
      return Response.json({ success: true, data: { id, deleted: true } });
    }
    const emailChanged =
      patch?.email !== undefined && patch.email !== current.email;
    if (emailChanged) {
      const [exists] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, patch!.email!));
      if (exists) return error("Email already in use", 409);
    }
    const [updated] = await tx
      .update(user)
      .set({
        name: patch?.name,
        email: patch?.email,
        isAdmin,
        updatedAt: new Date(),
        ...(emailChanged ? { emailVerified: false } : {}),
      })
      .where(eq(user.id, id))
      .returning();
    if (emailChanged || isAdmin !== current.isAdmin)
      await tx.delete(session).where(eq(session.userId, id));
    return Response.json({ success: true, data: updated });
  });
}
