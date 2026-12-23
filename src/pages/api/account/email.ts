import type { APIRoute } from "astro";
import { z } from "zod";
import { auth } from "../../../lib/auth";

const DUMMY_DOMAIN = "@revo.local";
const schema = z.object({
  email: z.string().trim().min(3).max(255),
});

export const POST: APIRoute = async ({ request }) => {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ success: false, message: "Invalid input" }, { status: 400 });
  }
  let { email } = parsed.data;
  if (!email.includes("@")) email = `${email}${DUMMY_DOMAIN}`;
  try {
    const response = await auth.api.changeEmail({
      body: { newEmail: email },
      headers: request.headers,
      asResponse: true,
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      return Response.json({
        success: false,
        message: (error as { message?: string }).message || "Failed to update email/username",
      });
    }
    return Response.json({ success: true, message: "Email/Username updated successfully" });
  } catch (error) {
    return Response.json(
      { success: false, message: (error as Error)?.message || "Failed to update email/username" },
      { status: 400 },
    );
  }
};
