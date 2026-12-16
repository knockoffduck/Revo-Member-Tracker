import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const dir = await mkdtemp(join(tmpdir(), "street-test-"));
try {
  const fixture = join(dir, "fixture");
  const db = new DatabaseSync(fixture);
  db.exec(
    "CREATE TABLE metadata(name,value); INSERT INTO metadata VALUES ('maxzoom',14); CREATE TABLE tiles(id); INSERT INTO tiles VALUES(1)",
  );
  db.close();
  const bytes = await readFile(fixture);
  for (const scenario of [
    "resume",
    "rotated",
    "range",
    "unstable",
    "corrupt",
  ]) {
    const target = join(dir, scenario);
    process.argv[2] = target;
    await writeFile(
      target + ".part",
      scenario === "rotated" ? Buffer.alloc(512) : bytes.subarray(0, 512),
    );
    await writeFile(
      target + ".part.etag",
      scenario === "rotated" ? '"old"' : '"current"',
    );
    const requests = [];
    globalThis.fetch = async (_, options) => {
      const headers = {
        etag: '"current"',
        "content-length": String(bytes.length),
      };
      if (options.method === "HEAD") return new Response(null, { headers });
      const range = options.headers.Range;
      requests.push(range);
      if (scenario === "unstable") headers.etag = '"different"';
      if (range) {
        headers["content-range"] =
          `bytes ${scenario === "range" ? 0 : 512}-${bytes.length - 1}/${bytes.length}`;
        headers["content-length"] = String(bytes.length - 512);
        return new Response(
          scenario === "corrupt"
            ? Buffer.alloc(bytes.length - 512)
            : bytes.subarray(512),
          { status: 206, headers },
        );
      }
      return new Response(bytes, { headers });
    };
    const run = import("./fetch-streets.mjs?" + scenario);
    if (scenario === "unstable" || scenario === "corrupt") {
      await assert.rejects(
        run,
        scenario === "unstable" ? /did not finish/ : /SQLite|malformed/,
      );
      if (scenario === "unstable") assert.equal(requests.length, 6);
      await assert.rejects(readFile(target + ".part"), { code: "ENOENT" });
    } else {
      await run;
      assert.deepEqual(
        requests,
        scenario === "range"
          ? ["bytes=512-", undefined]
          : [scenario === "resume" ? "bytes=512-" : undefined],
      );
      assert.deepEqual(await readFile(target), bytes);
    }
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
