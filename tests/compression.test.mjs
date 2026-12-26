import { expect, test } from "bun:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import {
  compressResponse,
  pickEncoding,
  MIN_COMPRESS_BYTES,
} from "../src/lib/server/compress";
import { createPageCache } from "../src/lib/server/page-cache";

const bigHtml = `<html><body>${"<p>Revo Tracker gym reading</p>".repeat(120)}</body></html>`;

test("negotiates br and gzip with q-values", () => {
  expect(pickEncoding("gzip, deflate, br, zstd")).toBe("br");
  expect(pickEncoding("gzip, br;q=0.5")).toBe("gzip");
  expect(pickEncoding("br;q=0, gzip;q=0")).toBeUndefined();
  expect(pickEncoding("identity")).toBeUndefined();
  expect(pickEncoding("gzip;q=0.8, br;q=0.8")).toBe("br");
});

test("compressResponse encodes HTML and advertises Vary", async () => {
  const response = new Response(bigHtml, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
  const br = await compressResponse(response, "gzip, br");
  expect(br.headers.get("content-encoding")).toBe("br");
  expect(br.headers.get("vary")).toContain("Accept-Encoding");
  expect(Buffer.from(brotliDecompressSync(await br.arrayBuffer())).toString()).toBe(bigHtml);

  const gzip = await compressResponse(
    new Response(bigHtml, { headers: { "content-type": "text/html" } }),
    "gzip",
  );
  expect(gzip.headers.get("content-encoding")).toBe("gzip");
  expect(Buffer.from(gunzipSync(await gzip.arrayBuffer())).toString()).toBe(bigHtml);

  const plain = await compressResponse(
    new Response(bigHtml, { headers: { "content-type": "text/html" } }),
    "",
  );
  expect(plain.headers.get("content-encoding")).toBeNull();
  expect(plain.headers.get("vary")).toContain("Accept-Encoding");
  expect(await plain.text()).toBe(bigHtml);
});

test("compressResponse skips streams, pre-encoded and small responses", async () => {
  const sse = new Response("data: {}\n\n", {
    headers: { "content-type": "text/event-stream" },
  });
  expect((await compressResponse(sse, "gzip")).headers.get("content-encoding")).toBeNull();

  const encoded = new Response("already", {
    headers: { "content-type": "text/html", "content-encoding": "gzip" },
  });
  expect((await compressResponse(encoded, "br")).headers.get("content-encoding")).toBe("gzip");

  const small = new Response("<p>hi</p>", {
    headers: { "content-type": "text/html" },
  });
  expect((await compressResponse(small, "gzip")).headers.get("content-encoding")).toBeNull();
});

test("page cache stores compressed variants and serves raw independently", async () => {
  const cache = createPageCache({ ttlMs: 60_000 });
  let loads = 0;
  const load = async () => {
    loads += 1;
    return new Response(bigHtml, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        vary: "Cookie",
      },
    });
  };
  const br = await cache.get("/", load, "gzip, br");
  expect(br.headers.get("content-encoding")).toBe("br");
  expect(br.headers.get("vary")).toContain("Cookie");
  expect(br.headers.get("vary")).toContain("Accept-Encoding");
  expect(Buffer.from(brotliDecompressSync(await br.arrayBuffer())).toString()).toBe(bigHtml);

  const raw = await cache.get("/", load, "");
  expect(raw.headers.get("content-encoding")).toBeNull();
  expect(raw.headers.get("vary")).toContain("Accept-Encoding");
  expect(await raw.text()).toBe(bigHtml);

  const gzip = await cache.get("/", load, "gzip");
  expect(gzip.headers.get("content-encoding")).toBe("gzip");
  expect(Buffer.from(gunzipSync(await gzip.arrayBuffer())).toString()).toBe(bigHtml);
  expect(loads).toBe(1);
  expect(bigHtml.length).toBeGreaterThan(MIN_COMPRESS_BYTES);
});
