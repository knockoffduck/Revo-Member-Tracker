import { createHash } from "node:crypto";

// Short opaque content hash for JSON values (server-only).
export function jsonHash(value: unknown) {
  return createHash("sha256")
    .update(JSON.stringify(value))
    .digest("base64url")
    .slice(0, 16);
}
