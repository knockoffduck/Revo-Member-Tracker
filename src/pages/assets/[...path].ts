import type { APIRoute } from "astro";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { pickEncoding } from "../../lib/server/compress";

const ASSET_ROOT = resolve(fileURLToPath(new URL("../../client-assets/", import.meta.url)));
const TYPES: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
};
const COMPRESSIBLE: Record<string, true> = {
  ".js": true,
  ".mjs": true,
  ".css": true,
  ".svg": true,
  ".json": true,
  ".txt": true,
  ".map": true,
};

async function readVariant(file: string, encoding: "br" | "gzip") {
  try {
    return await readFile(`${file}${encoding === "br" ? ".br" : ".gz"}`);
  } catch {
    return null;
  }
}

const handler: APIRoute = async ({ params, request }) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const raw = params.path ?? "";
  if (!raw || raw.includes("\0")) return new Response(null, { status: 404 });
  let relative: string;
  try {
    relative = decodeURIComponent(raw).replaceAll("\\", "/");
  } catch {
    return new Response(null, { status: 404 });
  }
  const file = resolve(ASSET_ROOT, relative);
  if (!file.startsWith(ASSET_ROOT + sep)) return new Response(null, { status: 404 });

  let info;
  try {
    info = await stat(file);
  } catch {
    return new Response(null, { status: 404 });
  }
  if (!info.isFile()) return new Response(null, { status: 404 });

  const type = extname(file).toLowerCase();
  const compressible = Boolean(COMPRESSIBLE[type]);
  let encoding: "br" | "gzip" | undefined;
  let body: Uint8Array<ArrayBuffer> | null = null;
  if (compressible) {
    const picked = pickEncoding(request.headers.get("accept-encoding"));
    if (picked) {
      const variant = await readVariant(file, picked);
      if (variant) {
        encoding = picked;
        body = new Uint8Array(variant);
      } else if (picked === "br") {
        const fallback = await readVariant(file, "gzip");
        if (fallback) {
          encoding = "gzip";
          body = new Uint8Array(fallback);
        }
      }
    }
  }
  if (!body) {
    try {
      body = new Uint8Array(await readFile(file));
    } catch {
      return new Response(null, { status: 404 });
    }
  }

  const etag = `"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}${encoding ? "-" + encoding : ""}"`;
  const headers = new Headers({
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Type": TYPES[type] ?? "application/octet-stream",
    ETag: etag,
  });
  if (compressible) headers.set("Vary", "Accept-Encoding");
  if (encoding) headers.set("Content-Encoding", encoding);
  if (
    request.headers.get("if-none-match")?.split(",").some((tag) => {
      const value = tag.trim();
      return value === "*" || value === etag;
    })
  ) {
    return new Response(null, { status: 304, headers });
  }
  headers.set("Content-Length", String(body.byteLength));
  if (request.method === "HEAD") return new Response(null, { headers });
  return new Response(body, { headers });
};

export const GET = handler;
export const HEAD = handler;
