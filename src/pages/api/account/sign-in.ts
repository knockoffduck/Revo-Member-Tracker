import type { APIRoute } from "astro";
import { z } from "zod";
import { auth, baseAuthUrl, isTrustedOrigin } from "../../../lib/auth";
import { enforceRateLimit } from "../../../lib/security";

const DUMMY_DOMAIN = "@revo.local";
const schema = z.object({
  email: z.string().trim().min(3).max(255),
  password: z.string().min(1),
});

export const POST: APIRoute = async ({ request }) => {
  try {
    enforceRateLimit("auth:sign-in", request.headers, {
      limit: 10,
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
      { success: false, message: "Invalid form data. Please check your entries." },
      { status: 400 },
    );
  }
  let { email } = parsed.data;
  if (!email.includes("@")) email = `${email}${DUMMY_DOMAIN}`;
  const target = new URL("/api/auth/sign-in/email", request.url);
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
      body: JSON.stringify({ email, password: parsed.data.password }),
    }),
  );
};
