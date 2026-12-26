import {
  addVary,
  applyEncoding,
  compressBody,
  isCompressibleType,
  MIN_COMPRESS_BYTES,
  pickEncoding,
  type ContentEncoding,
} from "./compress";

const DEFAULT_TTL_MS = 5_000;
const MIN_TTL_MS = 1_000;
const MAX_TTL_MS = 60_000;
const DEFAULT_MAX_ENTRIES = 96;
const DEFAULT_MAX_BODY_BYTES = 384 * 1024;

// Headers that describe the wire encoding of the original body. The cached body
// is already decoded bytes, so reusing these headers would corrupt responses.
const OMIT_HEADERS: Record<string, true> = {
  connection: true,
  "content-encoding": true,
  "content-length": true,
  "keep-alive": true,
  "proxy-authenticate": true,
  "proxy-authorization": true,
  te: true,
  trailer: true,
  "transfer-encoding": true,
  upgrade: true,
};

export type PageCacheConfig = {
  ttlMs?: number;
  maxEntries?: number;
  maxBodyBytes?: number;
  now?: () => number;
  /** Content-type substrings eligible for caching. Defaults to HTML pages. */
  cacheableTypes?: readonly string[];
};

type CachedResponseData = {
  body: Uint8Array<ArrayBuffer>;
  status: number;
  statusText: string;
  headers: [string, string][];
  variants?: Partial<Record<ContentEncoding, Uint8Array<ArrayBuffer>>>;
};

type CacheEntry = {
  data: CachedResponseData;
  expires: number;
};

export type PageCache = {
  get(
    key: string,
    load: () => Response | Promise<Response>,
    acceptEncoding?: string | null,
  ): Promise<Response>;
  clear(): void;
  readonly size: number;
};

export function resolvePageCacheTtl(raw = process.env.PAGE_CACHE_TTL_MS) {
  const parsed = raw === undefined || raw === "" ? NaN : Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_TTL_MS;
  return Math.min(MAX_TTL_MS, Math.max(MIN_TTL_MS, Math.floor(parsed)));
}

function captureHeaders(headers: Headers): [string, string][] {
  const out: [string, string][] = [];
  headers.forEach((value, name) => {
    const lower = name.toLowerCase();
    if (lower === "set-cookie" || OMIT_HEADERS[lower]) return;
    out.push([name, value]);
  });
  const cookies =
    typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : (() => {
          const value = headers.get("set-cookie");
          return value ? [value] : [];
        })();
  for (const cookie of cookies) out.push(["set-cookie", cookie]);
  return out;
}

function buildHeaders(entries: [string, string][]) {
  const headers = new Headers();
  for (const [name, value] of entries) headers.append(name, value);
  return headers;
}

function encodeCachedBody(
  data: CachedResponseData,
  acceptEncoding: string | null | undefined,
) {
  if (!acceptEncoding || data.body.byteLength < MIN_COMPRESS_BYTES)
    return { body: data.body, encoding: undefined };
  const contentType =
    data.headers.find(([name]) => name.toLowerCase() === "content-type")?.[1] ??
    "";
  if (!isCompressibleType(contentType))
    return { body: data.body, encoding: undefined };
  const encoding = pickEncoding(acceptEncoding);
  if (!encoding) return { body: data.body, encoding: undefined };
  const variants = (data.variants ??= {});
  let compressed = variants[encoding];
  if (!compressed) {
    compressed = compressBody(data.body, encoding);
    variants[encoding] = compressed;
  }
  return { body: compressed, encoding };
}

function toResponse(
  data: CachedResponseData,
  acceptEncoding?: string | null,
) {
  const nullBodyStatus =
    data.status === 204 || data.status === 205 || data.status === 304;
  const headers = buildHeaders(data.headers);
  let body = nullBodyStatus || data.body.byteLength === 0 ? null : data.body;
  if (body) {
    const contentType =
      data.headers.find(([name]) => name.toLowerCase() === "content-type")?.[1] ??
      "";
    const canEncode =
      data.body.byteLength >= MIN_COMPRESS_BYTES &&
      isCompressibleType(contentType);
    const encoded = canEncode
      ? encodeCachedBody(data, acceptEncoding)
      : { body: data.body, encoding: undefined };
    body = encoded.body;
    if (canEncode) addVary(headers);
    if (encoded.encoding) applyEncoding(headers, encoded.encoding);
  }
  return new Response(body, {
    status: data.status,
    statusText: data.statusText,
    headers,
  });
}

function hasSetCookie(headers: Headers) {
  if (headers.get("set-cookie") !== null) return true;
  return typeof headers.getSetCookie === "function"
    ? headers.getSetCookie().length > 0
    : false;
}

export function createPageCache(config: PageCacheConfig = {}): PageCache {
  const ttlMs = Math.max(0, config.ttlMs ?? resolvePageCacheTtl());
  const maxEntries = Math.max(
    1,
    Math.floor(config.maxEntries ?? DEFAULT_MAX_ENTRIES),
  );
  const maxBodyBytes = Math.max(
    1,
    Math.floor(config.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES),
  );
  const now = config.now ?? (() => Date.now());
  const cacheableTypes = config.cacheableTypes ?? ["text/html"];

  const entries = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<CachedResponseData>>();
  let generation = 0;

  function store(key: string, data: CachedResponseData) {
    if (entries.has(key)) entries.delete(key);
    else if (entries.size >= maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest !== undefined) entries.delete(oldest);
    }
    entries.set(key, { data, expires: now() + ttlMs });
  }

  function read(key: string) {
    const entry = entries.get(key);
    if (!entry) return null;
    if (entry.expires <= now()) {
      entries.delete(key);
      return null;
    }
    // Refresh recency for LRU eviction.
    entries.delete(key);
    entries.set(key, entry);
    return entry.data;
  }

  async function loadAndCapture(
    key: string,
    load: () => Response | Promise<Response>,
    loadGeneration: number,
  ) {
    const response = await load();
    const buffer = await response.arrayBuffer();
    const body = buffer.byteLength === 0 ? new Uint8Array(0) : new Uint8Array(buffer);
    const data: CachedResponseData = {
      body,
      status: response.status,
      statusText: response.statusText,
      headers: captureHeaders(response.headers),
    };
    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    const cacheable =
      data.status === 200 &&
      cacheableTypes.some((type) => contentType.includes(type)) &&
      !hasSetCookie(response.headers) &&
      body.byteLength > 0 &&
      body.byteLength <= maxBodyBytes;
    if (cacheable && ttlMs > 0 && loadGeneration === generation) {
      store(key, data);
    }
    return data;
  }

  async function get(
    key: string,
    load: () => Response | Promise<Response>,
    acceptEncoding?: string | null,
  ) {
    const cached = read(key);
    if (cached) return toResponse(cached, acceptEncoding);

    const pending = inFlight.get(key);
    if (pending) return toResponse(await pending, acceptEncoding);

    const loadGeneration = generation;
    const promise = loadAndCapture(key, load, loadGeneration);
    inFlight.set(key, promise);
    try {
      return toResponse(await promise, acceptEncoding);
    } finally {
      if (inFlight.get(key) === promise) inFlight.delete(key);
    }
  }

  return {
    get,
    clear() {
      generation += 1;
      entries.clear();
      inFlight.clear();
    },
    get size() {
      return entries.size;
    },
  };
}

const SESSION_COOKIE_NAMES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
];

export function hasSessionCookie(request: Request) {
  const cookie = request.headers.get("cookie");
  if (!cookie) return false;
  for (const part of cookie.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const name = part.slice(0, separator).trim();
    if (SESSION_COOKIE_NAMES.includes(name)) return true;
  }
  return false;
}

export function isCacheablePagePath(pathname: string) {
  if (
    pathname === "/" ||
    pathname === "/gyms" ||
    pathname === "/updates" ||
    pathname === "/about" ||
    pathname === "/how-to-use" ||
    pathname === "/support"
  ) {
    return true;
  }
  return /^\/gyms\/[^/]+$/.test(pathname);
}

export function isCacheablePageRequest(request: Request, pathname?: string) {
  const path = pathname ?? new URL(request.url).pathname;
  return (
    request.method === "GET" &&
    isCacheablePagePath(path) &&
    !hasSessionCookie(request)
  );
}

export function isCacheableDataPath(pathname: string) {
  return (
    pathname === "/live.json" ||
    pathname === "/api/db/gyminfo" ||
    pathname === "/api/db/gym-history" ||
    pathname === "/sitemap.xml" ||
    /^\/history\/[^/]+\/\d{4}-\d{2}-\d{2}$/.test(pathname)
  );
}

export function isCacheableDataRequest(request: Request, pathname?: string) {
  const path = pathname ?? new URL(request.url).pathname;
  return (
    request.method === "GET" &&
    isCacheableDataPath(path) &&
    !hasSessionCookie(request)
  );
}

let defaultCache: PageCache | null = null;
let dataCache: PageCache | null = null;

function getDefaultCache() {
  if (!defaultCache) defaultCache = createPageCache();
  return defaultCache;
}

function getDataCache() {
  if (!dataCache)
    dataCache = createPageCache({
      maxEntries: 256,
      cacheableTypes: ["application/json", "application/xml", "text/xml"],
    });
  return dataCache;
}

export function getCachedResponse(
  key: string,
  load: () => Response | Promise<Response>,
  acceptEncoding?: string | null,
) {
  return getDefaultCache().get(key, load, acceptEncoding);
}

export function getCachedDataResponse(
  key: string,
  load: () => Response | Promise<Response>,
  acceptEncoding?: string | null,
) {
  return getDataCache().get(key, load, acceptEncoding);
}

export function clearPageCache() {
  defaultCache?.clear();
  dataCache?.clear();
}
