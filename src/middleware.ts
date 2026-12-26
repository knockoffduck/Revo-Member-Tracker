import { defineMiddleware } from "astro:middleware";
import { getCurrentUser } from "./lib/session";
import {
  getCachedDataResponse,
  getCachedResponse,
  isCacheableDataRequest,
  isCacheablePageRequest,
} from "./lib/server/page-cache";
import { compressResponse } from "./lib/server/compress";

interface IpRecord {
  count: number;
  firstSeen: number;
  lastSeen: number;
  paths: Set<string>;
  userAgents: Set<string>;
}

const ipTracker = new Map<string, IpRecord>();
const IP_LOG_INTERVAL_MS = 60 * 1000;
const IP_SUSPICIOUS_THRESHOLD = 30;
const IP_TRACKER_MAX_ENTRIES = 50_000;
let lastSummaryLog = Date.now();

function logIpSummary() {
  if (ipTracker.size === 0) return;
  const entries = [...ipTracker.entries()].sort(
    (a, b) => b[1].count - a[1].count,
  );
  const totalRequests = entries.reduce((sum, [, r]) => sum + r.count, 0);
  console.log(
    `[IP-TRACKER] Summary (${ipTracker.size} unique IPs, ${totalRequests} total requests):`,
  );
  for (const [ip, record] of entries.slice(0, 10)) {
    const flag = record.count >= IP_SUSPICIOUS_THRESHOLD ? " ! " : " ";
    console.log(
      `[IP-TRACKER]${flag}${ip}: ${record.count} reqs | ${record.paths.size} paths | UA: ${[...record.userAgents][0] ?? "none"}`,
    );
  }
  ipTracker.clear();
}

function trackRequest(ip: string, pathname: string, userAgent: string) {
  const now = Date.now();
  if (ipTracker.size >= IP_TRACKER_MAX_ENTRIES) logIpSummary();
  const existing = ipTracker.get(ip);
  if (!existing) {
    ipTracker.set(ip, {
      count: 1,
      firstSeen: now,
      lastSeen: now,
      paths: new Set([pathname]),
      userAgents: new Set([userAgent.slice(0, 80)]),
    });
  } else {
    existing.count += 1;
    existing.lastSeen = now;
    existing.paths.add(pathname);
    existing.userAgents.add(userAgent.slice(0, 80));
  }
  const record = ipTracker.get(ip)!;
  if (record.count === IP_SUSPICIOUS_THRESHOLD) {
    console.warn(
      `[IP-TRACKER] Suspicious activity: ${ip} hit ${record.count} requests | paths: ${[...record.paths].slice(0, 5).join(", ")}`,
    );
  }
  if (now - lastSummaryLog >= IP_LOG_INTERVAL_MS) {
    lastSummaryLog = now;
    logIpSummary();
  }
}

const rateLimitStore = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_BOTS = 40;
const RATE_LIMIT_MAX_ENTRIES = 50_000;
let lastRateLimitSweep = 0;

function sweepRateLimitStore(now: number) {
  if (now - lastRateLimitSweep < 60_000) return;
  lastRateLimitSweep = now;
  for (const [ip, entry] of rateLimitStore) {
    if (entry.resetAt <= now) rateLimitStore.delete(ip);
  }
}

function getClientIp(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  if (forwardedFor) return forwardedFor.split(",")[0]?.trim() ?? "unknown";
  return realIp?.trim() ?? "unknown";
}

const TRUSTED_IPS = (process.env.TRUSTED_IPS ?? "")
  .split(",")
  .map((entry) => entry.trim())
  .filter(Boolean);

function normaliseIp(value: string) {
  const trimmed = value.trim().toLowerCase();
  const unbracketed =
    trimmed.startsWith("[") && trimmed.includes("]")
      ? trimmed.slice(1, trimmed.indexOf("]"))
      : trimmed;
  return unbracketed.startsWith("::ffff:") ? unbracketed.slice(7) : unbracketed;
}

function ipv4ToInt(ip: string) {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value;
}

function matchesEntry(ip: string, entry: string) {
  const candidate = normaliseIp(ip);
  const target = normaliseIp(entry);
  if (candidate === target) return true;
  if (target.includes("/")) {
    const [network, bitsRaw] = target.split("/");
    const bits = Number(bitsRaw);
    if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
    const networkValue = ipv4ToInt(network);
    const candidateValue = ipv4ToInt(candidate);
    if (networkValue === null || candidateValue === null) return false;
    if (bits === 0) return false;
    const mask =
      bits === 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
    return (networkValue & mask) === (candidateValue & mask);
  }
  return false;
}

function isTrustedIp(ip: string) {
  if (!ip || ip === "unknown" || TRUSTED_IPS.length === 0) return false;
  return TRUSTED_IPS.some((entry) => matchesEntry(ip, entry));
}

function isTrustedRequest(request: Request) {
  if (TRUSTED_IPS.length === 0) return false;
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const hops = forwardedFor
      .split(",")
      .map((hop) => hop.trim())
      .filter(Boolean);
    const peer = hops[hops.length - 1];
    if (peer && isTrustedIp(peer)) return true;
  }
  const realIp = request.headers.get("x-real-ip");
  return !!realIp && isTrustedIp(realIp);
}

function isRateLimited(ip: string) {
  const now = Date.now();
  sweepRateLimitStore(now);
  if (!rateLimitStore.has(ip) && rateLimitStore.size >= RATE_LIMIT_MAX_ENTRIES) {
    let oldestKey: string | null = null;
    let oldestReset = Infinity;
    for (const [key, entry] of rateLimitStore) {
      if (entry.resetAt < oldestReset) {
        oldestReset = entry.resetAt;
        oldestKey = key;
      }
    }
    if (oldestKey) rateLimitStore.delete(oldestKey);
  }
  const current = rateLimitStore.get(ip);
  if (!current || current.resetAt <= now) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  if (current.count >= RATE_LIMIT_MAX_BOTS) return true;
  current.count += 1;
  rateLimitStore.set(ip, current);
  return false;
}

const BAD_BOTS = [
  "semrush",
  "ahrefs",
  "mj12bot",
  "dotbot",
  "petalbot",
  "serpstat",
  "screaming frog",
  "gptbot",
  "claudebot",
  "ccbot",
  "dataforseo",
  "zoominfo",
  "headless",
  "phantom",
  "selenium",
  "puppeteer",
  "playwright",
  "scrapy",
  "python-requests",
  "python-urllib",
  "curl",
  "wget",
  "httpie",
  "go-http-client",
  "java/",
  "okhttp",
  "apache-httpclient",
];

const GOOD_BOTS = [
  "googlebot",
  "bingbot",
  "slurp",
  "duckduckbot",
  "baiduspider",
  "yandexbot",
  "facebookexternalhit",
  "twitterbot",
  "linkedinbot",
  "whatsapp",
  "telegrambot",
  "discordbot",
  "applebot",
];

function isBot(userAgent: string) {
  const ua = userAgent.toLowerCase();
  return BAD_BOTS.some((bot) => ua.includes(bot));
}

function isGoodBot(userAgent: string) {
  const ua = userAgent.toLowerCase();
  return GOOD_BOTS.some((bot) => ua.includes(bot));
}

function isNonHumanRequest(userAgent: string) {
  const ua = userAgent.trim();
  if (ua === "") return true;
  return isBot(ua) || isGoodBot(ua);
}

function shouldRedirectToHttps(request: Request) {
  if (process.env.NODE_ENV !== "production") return false;
  const proto = request.headers.get("x-forwarded-proto");
  const host = request.headers.get("host");
  const previewOrigins = (process.env.PRIVATE_PREVIEW_ORIGIN ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (host && previewOrigins.includes(`http://${host}`)) return false;
  const authUrl = process.env.BETTER_AUTH_URL || process.env.ORIGIN;
  const hostname = authUrl ? new URL(authUrl).hostname : new URL(request.url).hostname;
  const isLocalhost =
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  return proto === "http" && !isLocalhost;
}

function applySecurityHeaders(response: Response) {
  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "object-src 'none'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https:",
    "connect-src 'self'",
    "frame-src 'none'",
  ];
  const base = process.env.BETTER_AUTH_URL || process.env.ORIGIN || "";
  if (process.env.NODE_ENV === "production" && base.startsWith("https://")) {
    directives.push("upgrade-insecure-requests");
  }
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", directives.join("; "));
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  if (process.env.NODE_ENV === "production" && base.startsWith("https://")) {
    headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload",
    );
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export const onRequest = defineMiddleware(async (context, next) => {
  const request = context.request;
  const url = new URL(request.url);

  if (shouldRedirectToHttps(request)) {
    const secureUrl = new URL(
      process.env.BETTER_AUTH_URL || process.env.ORIGIN || url.origin,
    );
    secureUrl.pathname = url.pathname;
    secureUrl.search = url.search;
    secureUrl.protocol = "https:";
    return new Response(null, {
      status: 301,
      headers: { Location: secureUrl.toString() },
    });
  }

  const pathname = url.pathname;
  if (
    pathname.startsWith("/_astro/") ||
    pathname.startsWith("/@") ||
    pathname.startsWith("/src/") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/robots") ||
    pathname.startsWith("/sitemap") ||
    pathname.startsWith("/manifest") ||
    pathname.match(/\.(svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?|pbf)$/)
  ) {
    if (isCacheableDataRequest(request, pathname)) {
      return applySecurityHeaders(
        await getCachedDataResponse(
          pathname + url.search,
          () => next(),
          request.headers.get("accept-encoding"),
        ),
      );
    }
    return applySecurityHeaders(
      await compressResponse(
        await next(),
        request.headers.get("accept-encoding"),
        pathname,
      ),
    );
  }

  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent") ?? "";
  const trusted = isTrustedRequest(request);
  trackRequest(ip, pathname, userAgent);

  if (!trusted && isBot(userAgent)) {
    console.warn(`[IP-TRACKER] Blocked bad bot: ${ip} | UA: ${userAgent.slice(0, 80)}`);
    return new Response("Forbidden", { status: 403 });
  }
  if (!trusted && isNonHumanRequest(userAgent) && isRateLimited(ip)) {
    console.warn(`[IP-TRACKER] Rate limited bot: ${ip} | path: ${pathname}`);
    return new Response("Too Many Requests", {
      status: 429,
      headers: { "Retry-After": "60" },
    });
  }

  if (
    (pathname === "/admin" || pathname.startsWith("/admin/")) &&
    process.env.NODE_ENV !== "development"
  ) {
    const user = await getCurrentUser(request.headers).catch(() => null);
    if (!user?.isAdmin) {
      const next = url.pathname + url.search;
      return applySecurityHeaders(
        new Response(null, {
          status: 302,
          headers: {
            Location: "/auth/sign-in?next=" + encodeURIComponent(next),
          },
        }),
      );
    }
  }

  if (isCacheablePageRequest(request, pathname)) {
    const cacheKey = pathname + url.search;
    return applySecurityHeaders(
      await getCachedResponse(
        cacheKey,
        () => next(),
        request.headers.get("accept-encoding"),
      ),
    );
  }
  if (isCacheableDataRequest(request, pathname)) {
    const cacheKey = pathname + url.search;
    return applySecurityHeaders(
      await getCachedDataResponse(
        cacheKey,
        () => next(),
        request.headers.get("accept-encoding"),
      ),
    );
  }

  return applySecurityHeaders(
    await compressResponse(
      await next(),
      request.headers.get("accept-encoding"),
      pathname,
    ),
  );
});
