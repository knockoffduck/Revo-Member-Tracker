"use client";

import { useEffect } from "react";

/**
 * Registers the Revo Tracker service worker.
 *
 * The worker caches the app shell so a cold open from the iOS home screen
 * paints from disk instead of waiting on a full server render.
 *
 * Registration is deferred until the load event so it never competes with the
 * first paint, and re-checked when the app returns to the foreground so a new
 * deploy is picked up within one launch.
 */
export default function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    // Dev asset URLs are reused by Turbopack. A cache-first worker can pair
    // yesterday’s CSS with today's map component, even after a normal reload.
    if (process.env.NODE_ENV === "development") {
      void navigator.serviceWorker
        .getRegistration("/")
        .then(async (reg) => {
          if (
            !reg ||
            reg.active?.scriptURL !== new URL("/sw.js", location.origin).href
          )
            return;
          const removed = await reg.unregister();
          if (removed && navigator.serviceWorker.controller) location.reload();
        })
        .catch(() => {});
      return;
    }

    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // A failed registration must never break the app; it just means no cache.
      });
    };

    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
    }

    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.update())
        .catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  return null;
}
