#!/usr/bin/env node
/**
 * Download the Geofabrik Shortbread 1.0 archive used by the local street map.
 *
 * The file is large (about 2.7 GiB) and Geofabrik rotates it in place. A plain
 * resumed download can therefore stitch two versions together, which leaves a
 * corrupt SQLite file. This script pins the ETag from HEAD, validates every
 * ranged response against it, restarts from zero when the archive changes and
 * verifies the finished SQLite database before renaming it into place.
 *
 * Usage: node scripts/fetch-streets.mjs [target]
 * Default target: .local-maps/australia.mbtiles
 */
import { readFile, writeFile, open, rename, rm, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const URL =
  "https://download.geofabrik.de/australia-oceania/australia/australia-shortbread-1.0.mbtiles";
const target = resolve(
  process.argv[2] ||
    process.env.AUSTRALIA_MBTILES ||
    ".local-maps/australia.mbtiles",
);
const part = target + ".part";

async function head() {
  const res = await fetch(URL, { method: "HEAD" });
  if (!res.ok) throw Error(`HEAD ${res.status}`);
  const etag = res.headers.get("etag");
  const length = Number(res.headers.get("content-length"));
  if (!etag || !Number.isFinite(length) || length <= 0)
    throw Error("HEAD did not return an ETag and length");
  return { etag, length };
}

async function size(path) {
  try {
    return (await stat(path)).size;
  } catch {
    return 0;
  }
}

function verify(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const check = db.prepare("PRAGMA quick_check").get();
    if (!check || Object.values(check)[0] !== "ok")
      throw Error("SQLite quick_check failed");
    const zoom = db
      .prepare(
        "SELECT max(cast(value AS integer)) AS z FROM metadata WHERE name='maxzoom'",
      )
      .get();
    const tiles = db.prepare("SELECT count(*) AS n FROM tiles").get();
    if (!zoom?.z || !tiles?.n) throw Error("Archive has no tiles");
    return { zoom: zoom.z, tiles: tiles.n };
  } finally {
    db.close();
  }
}

const verified = (path) => path + ".verified.json";

async function fingerprint(path) {
  const info = await stat(path, { bigint: true });
  return { size: String(info.size), mtimeNs: String(info.mtimeNs) };
}

async function cachedInfo(path) {
  try {
    const [fp, saved] = await Promise.all([
      fingerprint(path),
      readFile(verified(path), "utf8").then(JSON.parse),
    ]);
    if (saved.size === fp.size && saved.mtimeNs === fp.mtimeNs) {
      return { zoom: saved.zoom, tiles: saved.tiles };
    }
  } catch {}
  return null;
}

async function rememberVerified(path, info) {
  try {
    const fp = await fingerprint(path);
    await writeFile(
      verified(path),
      JSON.stringify({ ...fp, zoom: info.zoom, tiles: info.tiles }) + "\n",
    );
  } catch {}
}

const version = part + ".etag";
async function download(retries = 6) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    const { etag, length } = await head();
    let offset = await size(part);
    const saved = await readFile(version, "utf8").catch(() => null);
    if (saved !== etag || offset > length) {
      await rm(part, { force: true });
      await writeFile(version, etag);
      offset = 0;
    }
    if (offset === length) return;
    console.log(
      `Attempt ${attempt}: ${(offset / 1024 ** 2).toFixed(1)} of ` +
        `${(length / 1024 ** 2).toFixed(1)} MiB`,
    );
    try {
      const res = await fetch(URL, {
        headers: offset ? { Range: `bytes=${offset}-`, "If-Range": etag } : {},
      });
      const range = res.headers.get("content-range");
      const got = res.headers.get("etag");
      if (!res.ok || !res.body) {
        await res.body?.cancel();
        throw Error(`GET ${res.status}`);
      }
      const valid = offset
        ? res.status === 206 &&
          range === `bytes ${offset}-${length - 1}/${length}`
        : res.status === 200 &&
          Number(res.headers.get("content-length")) === length;
      if (!valid || got !== etag) {
        await res.body.cancel();
        console.warn("Archive version or range changed; restarting");
        await rm(part, { force: true });
        continue;
      }
      const fh = await open(part, offset ? "a" : "w");
      let done = offset;
      let mark = done;
      try {
        for await (const chunk of res.body) {
          await fh.writeFile(chunk);
          done += chunk.length;
          if (done - mark >= 64 * 1024 ** 2) {
            mark = done;
            console.log(`  ${(done / 1024 ** 2).toFixed(0)} MiB`);
          }
        }
      } finally {
        await fh.close();
      }
      if ((await size(part)) === length) return;
      console.warn("Connection ended early; resuming");
    } catch (error) {
      console.warn("Download error:", error?.message ?? error);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  throw Error("Download did not finish; rerun the script to resume");
}

let info = null;
await import("node:fs/promises").then(({ mkdir }) =>
  mkdir(dirname(target), { recursive: true }),
);
try {
  info = await cachedInfo(target);
  if (!info) {
    info = verify(target);
    await rememberVerified(target, info);
  }
  console.log(
    `Already present: ${target} (${info.tiles} tiles, max zoom ${info.zoom})`,
  );
  process.exit(0);
} catch {
  // Missing or incomplete target: continue with the download.
}

await download();
try {
  info = verify(part);
} catch (error) {
  await rm(part, { force: true });
  throw error;
}
await rename(part, target);
await rememberVerified(target, info);
await rm(version, { force: true });
console.log(`Ready: ${target} (${info.tiles} tiles, max zoom ${info.zoom})`);
