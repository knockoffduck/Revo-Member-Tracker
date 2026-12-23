import { eq } from "drizzle-orm";
import { db } from "../db";
import { user } from "../db/schema";
import { auth } from "./auth";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  gymPreferences: string[];
};

function normalizePreferences(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export async function getSession(headers: Headers) {
  return auth.api.getSession({ headers });
}

export async function getGymPreferencesForUser(userId: string) {
  const rows = await db
    .select({ gymPreferences: user.gymPreferences })
    .from(user)
    .where(eq(user.id, userId));
  return normalizePreferences(rows[0]?.gymPreferences);
}

export async function getCurrentUser(
  headers: Headers,
): Promise<SessionUser | null> {
  const session = await auth.api.getSession({ headers }).catch(() => null);
  const sessionUser = session?.user;
  if (!sessionUser) return null;

  const gymPreferences = await getGymPreferencesForUser(sessionUser.id);

  return {
    id: sessionUser.id,
    email: sessionUser.email,
    name: sessionUser.name ?? "",
    isAdmin: Boolean((sessionUser as { isAdmin?: boolean }).isAdmin),
    gymPreferences,
  };
}

export async function requireAdmin(headers: Headers) {
  const session = await auth.api.getSession({ headers });
  if (!session?.user) throw new Error("Unauthorized");
  if (!(session.user as { isAdmin?: boolean }).isAdmin) {
    throw new Error("Forbidden");
  }
  return session;
}

export async function isAdmin(headers: Headers) {
  try {
    await requireAdmin(headers);
    return true;
  } catch {
    return false;
  }
}
