import type { APIRoute } from "astro";
import plans from "../../lib/floor-plans.json";
import { createHash, randomUUID } from "node:crypto";
import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";

const dir = process.env.PLAN_DIR || ".plans";
const pending = new Map<string, Promise<Buffer>>();
async function load(src: string, file: string, type: string) {
  try {
    return await readFile(file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  const response = await fetch(src, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (
    !response.ok ||
    response.headers.get("content-type")?.split(";")[0] !== type
  )
    throw Error("Invalid plan");
  const bytes = Buffer.from(await response.arrayBuffer());
  await mkdir(dir, { recursive: true });
  const tmp = file + "." + randomUUID();
  await writeFile(tmp, bytes);
  await rename(tmp, file);
  return bytes;
}
export const GET: APIRoute = async ({ params }) => {
  const slug = params.slug;
  if (!slug || !Object.hasOwn(plans, slug))
    return new Response(null, { status: 404 });
  const src = plans[slug as keyof typeof plans];
  const type = src.endsWith(".png") ? "image/png" : "image/jpeg";
  const file = join(dir, createHash("sha256").update(src).digest("hex"));
  try {
    if (!pending.has(file))
      pending.set(
        file,
        load(src, file, type).finally(() => pending.delete(file)),
      );
    const bytes = await pending.get(file)!;
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public,max-age=86400",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
};
