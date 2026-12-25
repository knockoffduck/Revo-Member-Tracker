import type { APIRoute } from "astro";
import { auth } from "../../../lib/auth";

const BLOCKED_PATHS = new Set([
  "/api/auth/sign-in/email",
  "/api/auth/sign-up/email",
  "/api/auth/change-email",
  "/api/auth/change-password",
]);

const handler: APIRoute = ({ request }) => {
  const { pathname } = new URL(request.url);
  if (BLOCKED_PATHS.has(pathname)) {
    return Response.json(
      { message: "Use the account API endpoints for this action." },
      { status: 403 },
    );
  }
  return auth.handler(request);
};
export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = handler;
