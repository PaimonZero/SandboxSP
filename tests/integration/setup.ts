import type { Pool } from "pg";
import { runMigrations } from "../../src/database/migrate.js";

export async function prepareDatabase(pool: Pool) {
  await runMigrations(pool);
  await pool.query(`
    TRUNCATE webhook_attempts, webhook_deliveries, transactions, webhooks, sandbox_accounts
    RESTART IDENTITY CASCADE
  `);
}

export async function insertAccount(pool: Pool, balance = 100_000_000) {
  const result = await pool.query<{ id: number }>(
    `INSERT INTO sandbox_accounts (gateway, account_number, account_name, balance)
     VALUES ('Vietcombank', '1017588888', 'SEPAY TEST', $1) RETURNING id`,
    [balance],
  );
  return result.rows[0]!.id;
}

export async function insertWebhook(pool: Pool, apiKey = "top-secret-key") {
  const result = await pool.query<{ id: number }>(
    `INSERT INTO webhooks (name, url, api_key) VALUES ('Receiver', 'http://receiver.test/hook', $1)
     RETURNING id`,
    [apiKey],
  );
  return result.rows[0]!.id;
}

export async function insertWebhookAt(
  pool: Pool,
  url: string,
  apiKey = "top-secret-key",
) {
  const result = await pool.query<{ id: number }>(
    `INSERT INTO webhooks (name, url, api_key)
     VALUES ('Receiver', $1, $2) RETURNING id`,
    [url, apiKey],
  );
  return result.rows[0]!.id;
}
