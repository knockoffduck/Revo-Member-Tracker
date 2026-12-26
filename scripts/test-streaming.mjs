// Run after `bun run build`. The Astro standalone server must render the live
// map, gym list and gym detail pages from the data service.
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";

const host = "127.0.0.1";
const timestamp = new Date().toISOString();
const gym = {
  id: "testgym",
  name: "Mirrabooka",
  active: true,
  postcode: 6061,
  state: "WA",
  timezone: "Australia/Perth",
  area_size: 1200,
  Squat_Racks: 4,
  address: "Test Street",
  latitude: -31.9,
  longitude: 115.86,
};
const record = {
  id: "testcount",
  gym_id: gym.id,
  count: 123,
  percentage: 35,
  ratio: 40,
};
const fixture = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  res.setHeader("content-type", "application/json");
  if (url.pathname === "/snapshot") {
    res.end(JSON.stringify({ timestamp, gyms: [gym], records: [record], hours: {} }));
    return;
  }
  if (url.pathname.startsWith("/gyms/")) {
    res.end(JSON.stringify({ rows: [], trends: [] }));
    return;
  }
  res.statusCode = 404;
  res.end("{}");
});
fixture.listen(0, host);
await once(fixture, "listening");
const upstream = "http://" + host + ":" + fixture.address().port;
const port = 30000 + Math.floor(Math.random() * 20000);
const base = "http://" + host + ":" + port;
const child = spawn(process.execPath, ["dist/server/entry.mjs"], {
  env: {
    PATH: process.env.PATH,
    HOST: host,
    PORT: String(port),
    DATA_API: upstream,
    DATABASE_URL: "postgresql://build:build@127.0.0.1:1/build",
    BETTER_AUTH_SECRET: "local-test-only-long-secret-never-deploy",
    BETTER_AUTH_URL: base,
    PUBLIC_BASE_URL: base,
    NODE_ENV: "production",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
try {
  const started = Date.now();
  let ready = false;
  while (Date.now() - started < 15000) {
    if (child.exitCode !== null) throw new Error("Standalone server stopped");
    try {
      const probe = await fetch(base + "/robots.txt", {
        headers: { "user-agent": "Mozilla/5.0 test" },
      });
      if (probe.status < 500) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error("Startup timeout");
  for (const path of ["/", "/gyms", "/gyms/Mirrabooka"]) {
    const response = await fetch(base + path, {
      headers: { "user-agent": "Mozilla/5.0 test" },
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, /Mirrabooka/, path);
  }
  const refreshed = await fetch(base + "/api/refresh", {
    method: "POST",
    headers: { "user-agent": "Mozilla/5.0 test", origin: base },
  });
  assert.equal(refreshed.status, 200);
  const refreshBody = await refreshed.json();
  assert.equal(refreshBody.ok, true);
  assert.equal(typeof refreshBody.cleared, "boolean");
  console.log("Live map, gym list, gym detail and refresh routes rendered with fixture data");
} finally {
  child.kill();
  fixture.closeAllConnections();
  fixture.close();
}
