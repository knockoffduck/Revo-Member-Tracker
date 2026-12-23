import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "../db";
import { account, session, user, verification } from "../db/schema";

export function baseAuthUrl() {
  return (
    process.env.BETTER_AUTH_URL ||
    process.env.ORIGIN ||
    "http://localhost:4321"
  );
}

export function trustedOrigins() {
  const raw = process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "";
  const origins = new Set(
    raw
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
  try {
    const base = new URL(baseAuthUrl());
    origins.add(base.origin);
    if (
      base.hostname === "localhost" ||
      base.hostname === "127.0.0.1" ||
      base.hostname === "::1" ||
      base.hostname === "[::1]"
    ) {
      for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
        origins.add(`${base.protocol}//${host}${base.port ? ":" + base.port : ""}`);
      }
    }
  } catch {}
  return [...origins];
}

export function isTrustedOrigin(origin: string | null) {
  if (!origin) return false;
  return trustedOrigins().includes(origin);
}

export const auth = betterAuth({
  baseURL: baseAuthUrl(),
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: trustedOrigins(),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user,
      session,
      account,
      verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    changeEmail: {
      enabled: true,
    },
  },
  user: {
    additionalFields: {
      isAdmin: {
        input: false,
        defaultValue: false,
        type: "boolean",
      },
    },
    changeEmail: {
      enabled: true,
      updateEmailWithoutVerification: true,
    },
    deleteUser: {
      enabled: true,
    },
  },
});
