import type { APIRoute } from "astro";
import { DatabaseSync, type StatementSync } from "node:sqlite";

let lookup: StatementSync | undefined;
function tiles(path: string) {
  if (!lookup) {
    const db = new DatabaseSync(path, { readOnly: true });
    lookup = db.prepare(
      "SELECT tile_data FROM tiles WHERE zoom_level=? AND tile_column=? AND tile_row=?",
    );
  }
  return lookup;
}

export const GET: APIRoute = ({ params }) => {
  const path = process.env.STREET_MAP;
  if (!path) return new Response(null, { status: 404 });
  const raw = [params.z, params.x, params.y];
  const [z, x, y] = raw.map(Number);
  if (
    !raw.every((n) => n && /^\d{1,5}$/.test(n)) ||
    z > 14 ||
    x >= 2 ** z ||
    y >= 2 ** z
  )
    return new Response(null, { status: 400 });
  // XYZ counts rows from the north, whereas the MBTiles TMS grid starts at the south.
  const row = tiles(path).get(z, x, 2 ** z - 1 - y);
  const headers = new Headers({
    "Content-Type": "application/vnd.mapbox-vector-tile",
    "Cache-Control": "public,max-age=86400",
  });
  if (!row) return new Response(null, { status: 204, headers });
  const data = row.tile_data as Uint8Array<ArrayBuffer>;
  if (data[0] === 31 && data[1] === 139)
    headers.set("Content-Encoding", "gzip");
  return new Response(data, { headers });
};
