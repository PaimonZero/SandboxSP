import { pool } from "../config/database.js";
import { env } from "../config/env.js";

export async function seed() {
  await pool.query(
    `INSERT INTO sandbox_accounts (gateway, account_number, account_name, balance)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (gateway, account_number) DO NOTHING`,
    [
      env.SEED_ACCOUNT_GATEWAY,
      env.SEED_ACCOUNT_NUMBER,
      env.SEED_ACCOUNT_NAME,
      env.SEED_ACCOUNT_BALANCE,
    ],
  );
}

seed()
  .then(() => pool.end())
  .catch(async (error) => {
    console.error(
      "Seed failed",
      error instanceof Error ? error.message : error,
    );
    await pool.end();
    process.exitCode = 1;
  });
