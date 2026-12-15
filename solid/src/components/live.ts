import { onMount, onCleanup } from "solid-js";
export function refreshLive<T>(path: string, update: (data: T) => void) {
  onMount(() => {
    let active = true;
    let inFlight = false;
    const tick = async () => {
      if (document.hidden || inFlight) return;
      inFlight = true;
      try {
        const r = await fetch(path, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) return;
        const data = await r.json();
        if (active) update(data);
      } catch {
        /* Keep the last complete reading while offline. */
      } finally {
        inFlight = false;
      }
    };
    const interval = setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    onCleanup(() => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    });
  });
}
