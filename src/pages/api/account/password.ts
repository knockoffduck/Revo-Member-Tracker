import type { APIRoute } from "astro";
import { z } from "zod";
import { auth, isTrustedOrigin } from "../../../lib/auth";
import { strongPasswordSchema } from "../../../lib/server/validation";

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: strongPasswordSchema,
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
      return Response.json(
        {
          success: false,
          message: (error as { message?: string }).message || "Failed to update password",
        },
        { status: response.status },
      );
    }
    const headers = new Headers();
    copySetCookie(response, headers);
    return Response.json(
      { success: true, message: "Password updated successfully" },
      { headers },
    );
  } catch (error) {
    return Response.json(
      { success: false, message: (error as Error)?.message || "Failed to update password" },
      { status: 400 },
    );
  }
};
