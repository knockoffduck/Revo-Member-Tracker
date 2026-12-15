// Run after next build. A delayed replay must not hold the live map response.
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";

const host = "127.0.0.1";
const created = new Date().toISOString().replace("T", " ");
const gym = { id: "testgym", name: "Mirrabooka", active: true, postcode: 6061, state: "WA", timezone: "Australia/Perth", area_size: 1200 };
const reading = { id: "testcount", gym_id: gym.id, gym_name: gym.name, created, count: 123, percentage: 35 };
let release;
const gate = new Promise(resolve => { release = resolve; });
let replayRequests = 0;
let historyAborted = false;
let snapshotReads = 0;
const fixture = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  res.setHeader("content-type", "application/json");
  if (url.pathname === "/gyms/replay") {
    replayRequests++;
    res.once("close", () => { if (!res.writableEnded) historyAborted = true; });
    await gate;
    res.end(JSON.stringify({ until: Date.now(), data: { testgym: {} } }));
    return;
  }
  if (url.pathname.startsWith("/gyms/trends/")) {
    res.end(JSON.stringify({ message: "Success", data: [] }));
    return;
  }
  if (url.pathname.includes("Revo_Gym_Count") && url.searchParams.get("sort") === "-created") snapshotReads++;
  const items = url.pathname.includes("Revo_Gym_Count") ? [reading] : url.pathname.includes("Revo_Gyms") ? [gym] : [];
  res.end(JSON.stringify({ items, page: 1, perPage: 100, totalItems: items.length, totalPages: 1 }));
});
fixture.listen(0, host);
await once(fixture, "listening");
const upstream = "http://" + host + ":" + fixture.address().port;
const port = 30000 + Math.floor(Math.random() * 20000);
const base = "http://" + host + ":" + port;
const child = spawn(process.execPath, [".next/standalone/server.js"], {
  env: { PATH: process.env.PATH, HOSTNAME: host, PORT: String(port), TRACKER_API_URL: upstream,
    POCKETBASE_URL: upstream, DATABASE_URL: "postgresql://build:build@127.0.0.1:1/build",
    BETTER_AUTH_SECRET: "local-test-only-long-secret-never-deploy", BETTER_AUTH_URL: base },
  stdio: ["ignore", "pipe", "inherit"],
});
try {
  const ready = new Promise((resolve, reject) => {
    child.stdout.on("data", chunk => { if (/ready/i.test(chunk.toString())) resolve(); });
    child.once("exit", () => reject(new Error("Standalone server stopped")));
    setTimeout(() => reject(new Error("Startup timeout")), 15000).unref();
  });
  await ready;
  const response = await fetch(base, { signal: AbortSignal.timeout(10000) });
  assert.equal(response.status, 200);
  let html = "";
  for await (const chunk of response.body) {
    html += Buffer.from(chunk).toString();
    if (html.includes("Mirrabooka") && html.includes("Loading hourly history")) release();
  }
  assert.match(html, /Mirrabooka/);
  assert.match(html, /Loading hourly history/);
  assert.equal(replayRequests, 1);
  assert.equal(historyAborted, false, "Live map must stream before the history deadline");
  assert.equal(snapshotReads, 1);
  for (const path of ["/gyms", "/gyms/Mirrabooka"]) {
    const res = await fetch(base + path, { signal: AbortSignal.timeout(10000) });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Mirrabooka/);
  }
  console.log("Live map, gym list and gym details rendered with fixture data");
} finally {
  release();
  child.kill();
  fixture.closeAllConnections();
  fixture.close();
}
