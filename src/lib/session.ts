export type SessionUser = {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  gymPreferences: string[];
};

const SESSION_COOKIE_NAMES: Record<string, true> = {
  "better-auth.session_token": true,
  "__Secure-better-auth.session_token": true,
};

function normalizePreferences(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export function hasSessionCookie(headers: Headers): boolean {
  const cookie = headers.get("cookie");
  if (!cookie) return false;
  for (const part of cookie.split(/[;,]/)) {
    const index = part.indexOf("=");
    const name = (index === -1 ? part : part.slice(0, index)).trim();
    if (Object.hasOwn(SESSION_COOKIE_NAMES, name)) return true;
  }
  return false;
}

// Auth/DB modules are dynamically imported so anonymous requests never load
// better-auth, drizzle-orm or pg; static imports pull them into the SSR module graph.
export async function getSession(headers: Headers) {
  if (!hasSessionCookie(headers)) return null;
  const { auth } = await import("./auth");
  return auth.api.getSession({ headers });
}

export async function getGymPreferencesForUser(userId: string) {
  const [{ eq }, { db }, { user }] = await Promise.all([
    import("drizzle-orm"),
    import("../db"),
    import("../db/schema"),
  ]);
  const rows = await db
    .select({ gymPreferences: user.gymPreferences })
    .from(user)
    .where(eq(user.id, userId));
  return normalizePreferences(rows[0]?.gymPreferences);
}

const currentUserRequests = new WeakMap<Headers, Promise<SessionUser | null>>();

async function loadCurrentUser(headers: Headers): Promise<SessionUser | null> {
  const session = await getSession(headers).catch(() => null);
  const sessionUser = session?.user;
  if (!sessionUser) return null;

  const gymPreferences = await getGymPreferencesForUser(sessionUser.id);

  return {
    id: sessionUser.id,
    email: sessionUser.email,
    name: sessionUser.name ?? "",
    isAdmin: Boolean("isAdmin" in sessionUser && sessionUser.isAdmin),
    gymPreferences,
  };
}

export function getCurrentUser(headers: Headers): Promise<SessionUser | null> {
  const cached = currentUserRequests.get(headers);
  if (cached) return cached;
  const pending = loadCurrentUser(headers);
  currentUserRequests.set(headers, pending);
  void pending.catch(() => {
    if (currentUserRequests.get(headers) === pending)
      currentUserRequests.delete(headers);
  });
  return pending;
}

export async function requireAdmin(headers: Headers) {
  const session = await getSession(headers);
  if (!session?.user) throw new Error("Unauthorized");
  if (!("isAdmin" in session.user && session.user.isAdmin)) {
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
