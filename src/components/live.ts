import { onMount, onCleanup } from "solid-js";

const manualEvent = "tracker:refresh";
export function requestRefresh() {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ok);
    };
    // A page without a live listener must not leave the button spinning.
    const timer = setTimeout(() => finish(false), 9000);
    document.dispatchEvent(new CustomEvent(manualEvent, { detail: finish }));
  });
}

export function refreshLive<T>(
  path: string | (() => string),
  update: (data: T) => void,
  manualLoad?: () => Promise<boolean> | undefined,
) {
  onMount(() => {
    let active = true;
    let pending: Promise<boolean> | undefined;
    async function load() {
      try {
        const response = await fetch(
          typeof path === "function" ? path() : path,
          {
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
          },
        );
        if (!response.ok) return false;
        const data = await response.json();
        if (active) update(data);
        return true;
      } catch {
        // Keep the last complete reading while offline.
        return false;
      }
    }
    const refresh = () =>
      (pending ??= load().finally(() => {
        pending = undefined;
      }));
    const navigation = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    // A cached navigation (SW or HTTP cache) may carry older SSR props; refresh
    // once hydrated so the visible numbers catch up without waiting 60 s.
    if (navigation && navigation.transferSize === 0 && navigation.duration > 0)
      void refresh();
    const tick = () => {
      if (!document.hidden) void refresh();
    };
    const manual = (event: Event) => {
      const livePromise = refresh();
      const manualPromise = manualLoad?.();
      void Promise.all([livePromise, manualPromise ?? Promise.resolve(true)]).then(
        ([liveOk, manualOk]) =>
          (event as CustomEvent<(ok: boolean) => void>).detail(
            manualOk !== false && (manualPromise !== undefined || liveOk),
          ),
      );
    };
    const interval = setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    document.addEventListener(manualEvent, manual);
    onCleanup(() => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
      document.removeEventListener(manualEvent, manual);
    });
  });
}
