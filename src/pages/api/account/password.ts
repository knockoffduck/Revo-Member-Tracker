import type { APIRoute } from "astro";
import { z } from "zod";
import { auth } from "../../../lib/auth";

const passwordSchema = z
  .string()
  .min(10, { message: "Password must be at least 10 characters long" })
  .regex(/[a-z]/, { message: "Password must include a lowercase letter" })
  .regex(/[A-Z]/, { message: "Password must include an uppercase letter" })
  .regex(/\d/, { message: "Password must include a number" });

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});

export const POST: APIRoute = async ({ request }) => {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      {
        success: false,
        message: parsed.error.issues[0]?.message ?? "Invalid input",
      },
      { status: 400 },
    );
  }
  try {
    const response = await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
      headers: request.headers,
      asResponse: true,
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      return Response.json({
        success: false,
        message: (error as { message?: string }).message || "Failed to update password",
      });
    }
    return Response.json({ success: true, message: "Password updated successfully" });
  } catch (error) {
    return Response.json(
      { success: false, message: (error as Error)?.message || "Failed to update password" },
      { status: 400 },
    );
  }
};
