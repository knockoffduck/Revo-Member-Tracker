import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://build:build@localhost:5432/build";

export const pool = new Pool({ connectionString });
export const db = drizzle(pool);
