import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../../db";
import { user } from "../../../db/schema";
import { auth, isTrustedOrigin } from "../../../lib/auth";

const DUMMY_DOMAIN = "@revo.local";
const schema = z.object({
  email: z.string().trim().min(3).max(255),
});

function copySetCookie(source: Response, target: Headers) {
  for (const cookie of source.headers.getSetCookie?.() ?? []) {
    target.append("Set-Cookie", cookie);
  }
}

export const POST: APIRoute = async ({ request }) => {
  if (!isTrustedOrigin(request.headers.get("origin"))) {
    return Response.json({ success: false, message: "Invalid origin" }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return Response.json({ success: false, message: "Invalid content type" }, { status: 415 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ success: false, message: "Invalid input" }, { status: 400 });
  }
  let { email } = parsed.data;
  if (!email.includes("@")) email = `${email}${DUMMY_DOMAIN}`;
  try {
    const current = await auth.api.getSession({ headers: request.headers });
    if (!current?.user) {
      return Response.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }
    const existing = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email.toLowerCase()))
      .limit(1);
    if (existing[0] && existing[0].id !== current.user.id) {
      return Response.json(
        { success: false, message: "Email/username is already in use" },
        { status: 409 },
      );
    }
    if (current.user.emailVerified) {
      // This app uses email as a login identifier without a mail verification
      // flow; Better Auth refuses verified users unless a sender is configured.
      await db
        .update(user)
        .set({ email: email.toLowerCase(), emailVerified: false, updatedAt: new Date() })
        .where(eq(user.id, current.user.id));
      return Response.json({
        success: true,
        message: "Email/Username updated successfully",
      });
    }
    const response = await auth.api.changeEmail({
      body: { newEmail: email },
      headers: request.headers,
      asResponse: true,
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      return Response.json(
        {
          success: false,
          message: (error as { message?: string }).message || "Failed to update email/username",
        },
        { status: response.status },
      );
    }
    const headers = new Headers();
    copySetCookie(response, headers);
    return Response.json(
      { success: true, message: "Email/Username updated successfully" },
      { headers },
    );
  } catch (error) {
    return Response.json(
      { success: false, message: (error as Error)?.message || "Failed to update email/username" },
      { status: 400 },
    );
  }
};
