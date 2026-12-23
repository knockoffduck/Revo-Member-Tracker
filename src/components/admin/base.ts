import { createSignal } from "solid-js";

const STORAGE_KEY = "revo-admin:base-url";

function defaultBaseUrl() {
  if (typeof document !== "undefined") {
    const injected = document
      .querySelector<HTMLElement>("[data-admin-api]")
      ?.dataset.adminApi;
    if (injected) return injected;
  }
  if (typeof window !== "undefined" && window.location.hostname.endsWith("dvcklab.com")) {
    return "https://revotrackerapi.dvcklab.com";
  }
  return "http://localhost:3001";
}

const [baseUrl, setBaseUrlSignal] = createSignal(defaultBaseUrl());

export { baseUrl };

export function initBaseUrl() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) setBaseUrlSignal(stored);
    else setBaseUrlSignal(defaultBaseUrl());
  } catch {
    // ignore storage access errors
  }
}

export function setBaseUrl(url: string) {
  const trimmed = url.trim().replace(/\/+$/, "");
  setBaseUrlSignal(trimmed);
  try {
    window.localStorage.setItem(STORAGE_KEY, trimmed);
  } catch {}
}

export function resetBaseUrl() {
  setBaseUrlSignal(defaultBaseUrl());
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

export function buildUrl(
  base: string,
  path: string,
  params?: Record<string, string | number | undefined>,
) {
  const url = new URL(
    path.startsWith("/") ? path : `/${path}`,
    base.endsWith("/") ? base : `${base}/`,
  );
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

export function buildProxyUrl(
  base: string,
  path: string,
  query?: Record<string, string | number | undefined>,
) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const pathUrl = new URL(normalizedPath, "http://localhost");
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        pathUrl.searchParams.set(key, String(value));
      }
    }
  }
  const targetPath = `${pathUrl.pathname}${pathUrl.search}`;
  return buildUrl(window.location.origin, "/api/admin/proxy", {
    baseUrl: base,
    path: targetPath,
  });
}
