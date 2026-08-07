import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Pool } from "pg";
import { pool } from "../config/database.js";

export async function runMigrations(
  database: Pool,
  directory = resolve("migrations"),
) {
  await database.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const files = (await readdir(directory))
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const applied = await database.query(
      "SELECT 1 FROM schema_migrations WHERE version = $1",
      [file],
    );
    if (applied.rowCount) continue;

    const client = await database.connect();
    try {
      await client.query("BEGIN");
      await client.query(await readFile(resolve(directory, file), "utf8"));
      await client.query("INSERT INTO schema_migrations(version) VALUES ($1)", [
        file,
      ]);
      await client.query("COMMIT");
      console.log(`Applied migration ${file}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}

const isEntrypoint =
  process.argv[1]?.endsWith("/migrate.ts") ||
  process.argv[1]?.endsWith("/migrate.js");
if (isEntrypoint) {
  runMigrations(pool)
    .then(() => pool.end())
    .catch(async (error) => {
      console.error(
        "Migration failed",
        error instanceof Error ? error.message : error,
      );
      await pool.end();
      process.exitCode = 1;
    });
}
