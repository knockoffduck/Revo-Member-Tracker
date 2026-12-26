import { expect, mock, test } from "bun:test";
import { fileURLToPath } from "node:url";

const srcLib = (name) =>
  fileURLToPath(new URL(`../src/lib/${name}`, import.meta.url));
const srcDb = (name) => fileURLToPath(new URL(`../src/db/${name}`, import.meta.url));

let authImported = false;
let getSessionImpl = async () => null;
let preferencesRows = [];
let dbError = null;

mock.module(srcLib("auth.ts"), () => {
  authImported = true;
  return {
    auth: {
      api: {
        getSession: (input) => getSessionImpl(input),
      },
    },
  };
});
mock.module("drizzle-orm", () => ({
  eq: (column, value) => ({ column, value }),
}));
mock.module(srcDb("index.ts"), () => ({
  db: {
    select: () => ({
      from: () => ({
        where: async () => {
          if (dbError) throw dbError;
          return preferencesRows;
        },
      }),
    }),
  },
}));
mock.module(srcDb("schema.ts"), () => ({
  user: { id: "id", gymPreferences: "gymPreferences" },
}));

const {
  getCurrentUser,
  getGymPreferencesForUser,
  getSession,
  hasSessionCookie,
  isAdmin,
  requireAdmin,
} = await import("../src/lib/session.ts");

test("session cookie detection matches only Better Auth cookie names", () => {
  expect(hasSessionCookie(new Headers())).toBe(false);
  expect(hasSessionCookie(new Headers({ cookie: "theme=dark; token=abc" }))).toBe(false);
  expect(
    hasSessionCookie(
      new Headers({ cookie: "other_session_token=abc; better-auth.session_token.extra=1" }),
    ),
  ).toBe(false);
  expect(
    hasSessionCookie(new Headers({ cookie: "theme=dark; better-auth.session_token=abc" })),
  ).toBe(true);
  expect(
    hasSessionCookie(
      new Headers({ cookie: "__Secure-better-auth.session_token=abc; theme=dark" }),
    ),
  ).toBe(true);
  expect(
    hasSessionCookie(new Headers({ cookie: "constructor=abc; toString=def" })),
  ).toBe(false);
});

test("anonymous requests skip auth and database modules", async () => {
  authImported = false;
  preferencesRows = [];
  const headers = new Headers({ cookie: "theme=dark; other_session_token=abc" });

  expect(await getSession(headers)).toBeNull();
  expect(await getCurrentUser(headers)).toBeNull();
  await expect(requireAdmin(headers)).rejects.toThrow("Unauthorized");
  expect(await isAdmin(headers)).toBe(false);
  expect(authImported).toBe(false);
});

test("a session cookie invokes auth and returns the session", async () => {
  authImported = false;
  getSessionImpl = async () => ({
    user: { id: "u1", email: "a@b.c", name: "A", isAdmin: true },
  });
  const headers = new Headers({
    cookie: "theme=dark; better-auth.session_token=token",
  });

  expect(await getSession(headers)).toEqual({
    user: { id: "u1", email: "a@b.c", name: "A", isAdmin: true },
  });
  expect(authImported).toBe(true);
  expect((await requireAdmin(headers)).user.id).toBe("u1");
});

test("getCurrentUser loads normalized gym preferences for secure cookies", async () => {
  getSessionImpl = async () => ({
    user: { id: "u1", email: "a@b.c", name: null, isAdmin: true },
  });
  preferencesRows = [{ gymPreferences: ["Belmont", 42, null, "Cockburn"] }];

  expect(
    await getCurrentUser(
      new Headers({ cookie: "__Secure-better-auth.session_token=abc" }),
    ),
  ).toEqual({
    id: "u1",
    email: "a@b.c",
    name: "",
    isAdmin: true,
    gymPreferences: ["Belmont", "Cockburn"],
  });
});

test("current user lookup is reused for the same request headers", async () => {
  let sessionCalls = 0;
  getSessionImpl = async () => {
    sessionCalls += 1;
    return { user: { id: "u-cache", email: "cache@example.com", name: "Cache" } };
  };
  preferencesRows = [{ gymPreferences: ["Belmont"] }];
  const headers = new Headers({
    cookie: "better-auth.session_token=cache",
  });

  const [first, second] = await Promise.all([
    getCurrentUser(headers),
    getCurrentUser(headers),
  ]);
  expect(sessionCalls).toBe(1);
  expect(first).toEqual(second);
  expect(first?.gymPreferences).toEqual(["Belmont"]);

  await getCurrentUser(new Headers({ cookie: "better-auth.session_token=other" }));
  expect(sessionCalls).toBe(2);
});

test("auth and database errors keep existing handling", async () => {
  const headers = new Headers({ cookie: "better-auth.session_token=abc" });

  getSessionImpl = async () => {
    throw new Error("auth down");
  };
  expect(await getCurrentUser(headers)).toBeNull();
  await expect(requireAdmin(headers)).rejects.toThrow("auth down");

  getSessionImpl = async () => ({
    user: { id: "u2", email: "x@y.z", name: "X", isAdmin: false },
  });
  await expect(requireAdmin(headers)).rejects.toThrow("Forbidden");

  dbError = new Error("db down");
  await expect(getGymPreferencesForUser("u2")).rejects.toThrow("db down");

  dbError = null;
  preferencesRows = [];
  expect(await getGymPreferencesForUser("u2")).toEqual([]);
});
