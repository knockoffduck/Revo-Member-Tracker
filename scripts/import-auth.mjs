// Run against a read-only MySQL backup and a fresh PostgreSQL database.
import mysql from "mysql2/promise";
import pg from "pg";
const { SOURCE_MYSQL, TARGET_POSTGRES } = process.env;
if (!SOURCE_MYSQL || !TARGET_POSTGRES)
  throw Error("Set SOURCE_MYSQL and TARGET_POSTGRES explicitly");
const tables = {
  user: "id name email email_verified image is_admin gym_preferences created_at updated_at",
  account:
    "id user_id account_id provider_id access_token refresh_token id_token access_token_expires_at refresh_token_expires_at scope password created_at updated_at",
  session:
    "id user_id token expires_at created_at updated_at ip_address user_agent",
  verification: "id identifier value expires_at created_at updated_at",
};
const source = await mysql.createConnection({
  uri: SOURCE_MYSQL,
  timezone: "Z",
  jsonStrings: true,
});
const target = new pg.Client({ connectionString: TARGET_POSTGRES });
try {
  await target.connect();
  await source.query("SET time_zone = '+00:00'");
  await source.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
  await source.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
  await target.query("BEGIN");
  await target.query(
    'LOCK TABLE "user",account,session,verification IN ACCESS EXCLUSIVE MODE',
  );
  for (const [table, list] of Object.entries(tables)) {
    const columns = list.split(" ");
    const names = columns.join(",");
    const existing = await target.query(
      'SELECT 1 FROM "' + table + '" LIMIT 1',
    );
    if (existing.rowCount) throw Error("Target must be empty");
    const [[{ total }]] = await source.query(
      "SELECT COUNT(*) AS total FROM `" + table + "`",
    );
    for (let i = 0; i < Number(total); i += 250) {
      const [rows] = await source.query(
        "SELECT " +
          names +
          " FROM `" +
          table +
          "` ORDER BY id LIMIT 250 OFFSET ?",
        [i],
      );
      const values = [];
      const placeholders = rows.map(
        (row) =>
          "(" +
          columns
            .map((name) => {
              let value = row[name];
              if (name === "is_admin" || name === "email_verified")
                value = Boolean(value);
              if (name === "gym_preferences" && value != null)
                value = JSON.stringify(
                  typeof value === "string" ? JSON.parse(value) : value,
                );
              return "$" + values.push(value);
            })
            .join(",") +
          ")",
      );
      await target.query(
        'INSERT INTO "' +
          table +
          '" (' +
          names +
          ") VALUES " +
          placeholders.join(","),
        values,
      );
    }
    const count = await target.query(
      'SELECT count(*) AS total FROM "' + table + '"',
    );
    if (Number(count.rows[0].total) !== Number(total))
      throw Error("Row count mismatch");
    console.log(table, total);
  }
  await target.query("COMMIT");
} catch (error) {
  await target.query("ROLLBACK").catch(() => {});
  throw Error("Account import aborted. " + (error.code || error.message));
} finally {
  await source.end();
  await target.end();
}
