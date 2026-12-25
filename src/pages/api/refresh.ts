import type { APIRoute } from "astro";
import { clearGymHistoryCaches } from "../../lib/server/gym-history";
import { clearPageCache } from "../../lib/server/page-cache";
import { clearDataCaches } from "../../lib/data";

const MIN_INTERVAL_MS = 2000;
let lastClearedAt = 0;

export const POST: APIRoute = async () => {
  const now = Date.now();
  const cleared = now - lastClearedAt >= MIN_INTERVAL_MS;
  if (cleared) {
    lastClearedAt = now;
    clearGymHistoryCaches();
    clearPageCache();
    clearDataCaches();
  }
  return Response.json(
    { ok: true, cleared, at: new Date(now).toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
};
