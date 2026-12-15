// Run against a local production build with a known gym and completed day.
// Example: node scripts/benchmark.mjs Belmont 2026-12-14
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

const [, , gym, date] = process.argv;
assert(gym && date, "Pass a gym name and a completed date (YYYY-MM-DD)");
const origin = "http://127.0.0.1:" + (process.env.PORT || "3000");
const history = "/api/db/gym-history?" + new URLSearchParams({ gym, date });
const headers = { "User-Agent": "Mozilla/5.0 (local performance test) Chrome/132.0.0.0 Safari/537.36" };
for (const path of ["/gyms/" + encodeURIComponent(gym), history + "&format=chart", "/gyms", "/", history]) {
    const times = [];
    let bytes;
    for (let i = 0; i < 10; i++) {
        const start = performance.now();
        const response = await fetch(origin + path, { headers, redirect: "error" });
        const body = await response.text();
        times.push(Math.round(performance.now() - start));
        assert.equal(response.status, 200, path);
        if (path.startsWith("/api/")) assert(Array.isArray(JSON.parse(body)));
        else assert(!body.includes("NEXT_HTTP_ERROR_FALLBACK") && body.includes(gym), "Missing gym in " + path);
        bytes = Buffer.byteLength(body);
    }
    const first = times.shift();
    times.sort((a, b) => a - b);
    console.log(path, { firstMs: first, warmMedianMs: times[4], decodedBytes: bytes });
}
