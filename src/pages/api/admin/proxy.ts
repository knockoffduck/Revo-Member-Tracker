import type { APIRoute } from "astro";
import { manageUsers } from "../../../lib/server/admin-users";
import { requireAdmin } from "../../../lib/session";

const ADMIN_API_TOKEN = process.env.ADMIN_API_TOKEN ?? "";

function getAllowedBaseUrls() {
  const raw =
    process.env.ADMIN_API_URLS ??
    process.env.PUBLIC_ADMIN_API_URL ??
    "http://localhost:3001";
  return raw
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

const normalizeBaseUrl = (url: string) => url.trim().replace(/\/+$/, "");

async function proxyRequest(request: Request) {
  try {
    await requireAdmin(request.headers);
  } catch {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawPath = searchParams.get("path");
  const rawBaseUrl = searchParams.get("baseUrl");
  if (!rawPath) {
    return Response.json({ success: false, error: "Missing path" }, { status: 400 });
  }
  const allowed = getAllowedBaseUrls();
  const baseUrl = normalizeBaseUrl(rawBaseUrl ?? allowed[0] ?? "");
  if (!allowed.includes(baseUrl)) {
    return Response.json({ success: false, error: "Invalid base URL" }, { status: 400 });
  }

  const upstreamBaseUrl =
    baseUrl === "https://revotrackerapi.dvcklab.com"
      ? normalizeBaseUrl(process.env.DATA_API ?? "http://data:4111")
      : baseUrl;
  const pathWithQuery = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  const targetUrl = new URL(pathWithQuery, `${upstreamBaseUrl}/`);
  for (const [key, value] of searchParams.entries()) {
    if (key !== "path" && key !== "baseUrl") targetUrl.searchParams.set(key, value);
  }
  if (targetUrl.origin !== new URL(upstreamBaseUrl).origin) {
    return Response.json({ success: false, error: "Invalid origin" }, { status: 400 });
  }
  if (/^\/admin\/users(?:\/|$)/.test(targetUrl.pathname)) {
    return manageUsers(request, targetUrl);
  }
  if (request.method === "PATCH" || request.method === "DELETE")
    return Response.json({ success: false }, { status: 405 });

  const upstreamHeaders = new Headers();
  const accept = request.headers.get("accept");
  if (accept) upstreamHeaders.set("Accept", accept);
  const contentType = request.headers.get("content-type");
  if (contentType) upstreamHeaders.set("Content-Type", contentType);
  if (ADMIN_API_TOKEN) upstreamHeaders.set("Authorization", `Bearer ${ADMIN_API_TOKEN}`);

  const wantsSse = accept?.includes("text/event-stream") ?? false;
  let body: BodyInit | undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    body = await request.arrayBuffer();
  }
  const upstream = await fetch(targetUrl.toString(), {
    method: request.method,
    headers: upstreamHeaders,
    body,
  });
  if (wantsSse && upstream.body) {
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") ?? "application/json",
    },
  });
}

export const GET: APIRoute = ({ request }) => proxyRequest(request);
export const POST: APIRoute = ({ request }) => proxyRequest(request);
export const PATCH: APIRoute = ({ request }) => proxyRequest(request);
export const DELETE: APIRoute = ({ request }) => proxyRequest(request);
