import { brotliCompressSync, constants, gzipSync } from "node:zlib";

export type ContentEncoding = "br" | "gzip";

export const MIN_COMPRESS_BYTES = 1024;
const MAX_STATIC_VARIANTS = 256;
const staticVariants = new Map<string, Uint8Array<ArrayBuffer>>();

function accepts(header: string, encoding: string) {
  let quality = 0;
  for (const part of header.split(",")) {
    const [token, ...params] = part.trim().toLowerCase().split(";");
    if (!token) continue;
    const q = params
      .map((p) => p.trim())
      .find((p) => p.startsWith("q="));
    const value = q === undefined ? 1 : Number(q.slice(2));
    if (!Number.isFinite(value) || value <= 0) continue;
    if (token === encoding || token === "*") quality = Math.max(quality, value);
  }
  return quality;
}

export function pickEncoding(header: string | null | undefined) {
  if (!header) return undefined;
  const br = accepts(header, "br");
  const gzip = accepts(header, "gzip");
  if (br > 0 && br >= gzip) return "br" as const;
  if (gzip > 0) return "gzip" as const;
  return undefined;
}

export function isCompressibleType(contentType: string) {
  const mime = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!mime || mime === "text/event-stream") return false;
  return (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/javascript" ||
    mime === "application/x-javascript" ||
    mime === "application/xml" ||
    mime === "application/manifest+json" ||
    mime === "image/svg+xml"
  );
}

export function compressBody(
  body: Uint8Array,
  encoding: ContentEncoding,
): Uint8Array<ArrayBuffer> {
  const result =
    encoding === "br"
      ? brotliCompressSync(body, {
          params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
        })
      : gzipSync(body, { level: 6 });
  return new Uint8Array(result);
}

export function addVary(headers: Headers) {
  const vary = headers.get("vary");
  if (!vary) headers.set("vary", "Accept-Encoding");
  else if (!/(?:^|,)\s*accept-encoding\b/i.test(vary))
    headers.set("vary", vary + ", Accept-Encoding");
}

export function applyEncoding(headers: Headers, encoding: ContentEncoding) {
  headers.set("content-encoding", encoding);
  headers.delete("content-length");
  addVary(headers);
}

export async function compressResponse(
  response: Response,
  acceptEncoding: string | null | undefined,
  cacheKey?: string,
): Promise<Response> {
  if (!response.body || response.status !== 200) return response;
  const headers = new Headers(response.headers);
  if (
    headers.has("content-encoding") ||
    /(?:^|,)\s*no-transform\b/i.test(headers.get("cache-control") ?? "") ||
    !isCompressibleType(headers.get("content-type") ?? "")
  )
    return response;
  const declaredLength = Number(headers.get("content-length") ?? "");
  if (Number.isFinite(declaredLength) && declaredLength > 0 && declaredLength < MIN_COMPRESS_BYTES)
    return response;
  const encoding = pickEncoding(acceptEncoding);
  if (!encoding) {
    addVary(headers);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  const cacheableStatic = cacheKey?.startsWith("/assets/") === true;
  const staticKey = cacheableStatic
    ? [
        cacheKey,
        encoding,
        headers.get("etag") ?? "",
        headers.get("content-length") ?? "",
      ].join("|")
    : "";
  const cached = cacheableStatic ? staticVariants.get(staticKey) : undefined;
  if (cached) {
    await response.body.cancel().catch(() => {});
    applyEncoding(headers, encoding);
    return new Response(cached, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  const raw = new Uint8Array(await response.arrayBuffer());
  if (raw.byteLength < MIN_COMPRESS_BYTES) {
    return new Response(raw, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  const compressed = compressBody(raw, encoding);
  if (cacheableStatic) {
    if (staticVariants.size >= MAX_STATIC_VARIANTS)
      staticVariants.delete(staticVariants.keys().next().value!);
    staticVariants.set(staticKey, compressed);
  }
  applyEncoding(headers, encoding);
  return new Response(compressed, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
