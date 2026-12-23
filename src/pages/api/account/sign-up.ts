import type { APIRoute } from "astro";
import { z } from "zod";
import { auth, baseAuthUrl, isTrustedOrigin } from "../../../lib/auth";
import { enforceRateLimit } from "../../../lib/security";

const DUMMY_DOMAIN = "@revo.local";
const passwordSchema = z
  .string()
  .min(10, { message: "Password must be at least 10 characters long" })
  .regex(/[a-z]/, { message: "Password must include a lowercase letter" })
  .regex(/[A-Z]/, { message: "Password must include an uppercase letter" })
  .regex(/\d/, { message: "Password must include a number" });

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().min(3).max(255),
  password: passwordSchema,
});

export const POST: APIRoute = async ({ request }) => {
  try {
    enforceRateLimit("auth:sign-up", request.headers, {
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });
  } catch (error) {
    return Response.json(
      { success: false, message: (error as Error).message },
      { status: 429 },
    );
  }
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json(
      { success: false, message: "Invalid request" },
      { status: 400 },
    );
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      {
        success: false,
        message:
          parsed.error.issues[0]?.message ??
          "Invalid form data. Please check your entries.",
      },
      { status: 400 },
    );
  }
  let { email } = parsed.data;
  if (!email.includes("@")) email = `${email}${DUMMY_DOMAIN}`;
  const target = new URL("/api/auth/sign-up/email", request.url);
  const headers = new Headers(request.headers);
  headers.set("Content-Type", "application/json");
  const caller = request.headers.get("origin");
  headers.set(
    "Origin",
    caller && isTrustedOrigin(caller)
      ? caller
      : new URL(baseAuthUrl()).origin,
  );
  return auth.handler(
    new Request(target, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: parsed.data.name.trim(),
        email,
        password: parsed.data.password,
      }),
    }),
  );
};
