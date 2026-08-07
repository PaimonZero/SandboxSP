import pg from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { env } from "../../src/config/env.js";
import { simulateTransaction } from "../../src/services/transaction-service.js";
import { insertAccount, insertWebhook, prepareDatabase } from "./setup.js";

const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 10 });

describe("transaction simulation", () => {
  beforeEach(async () => prepareDatabase(pool));
  afterAll(async () => pool.end());

  it("increments balance and atomically creates transaction and pending delivery", async () => {
    const accountId = await insertAccount(pool);
    await insertWebhook(pool);

    const result = await simulateTransaction(pool, {
      accountId,
      transferAmount: 500_000,
      content: "dh123456 thanh toan hoa don",
      description: "NGUYEN VAN A chuyen tien",
    });

    expect(result.queuedDeliveries).toBe(1);
    expect(result.transaction).toMatchObject({
      accountNumber: "1017588888",
      code: "DH123456",
      transferAmount: 500_000,
      accumulated: 100_500_000,
    });

    const state = await pool.query(
      `
      SELECT a.balance, t.accumulated, d.status, d.payload
      FROM sandbox_accounts a
      JOIN transactions t ON t.account_id = a.id
      JOIN webhook_deliveries d ON d.transaction_id = t.id
      WHERE a.id = $1
    `,
      [accountId],
    );
    expect(state.rows[0]).toMatchObject({
      balance: 100_500_000,
      accumulated: 100_500_000,
      status: "pending",
    });
    expect(state.rows[0].payload).toEqual(result.transaction);
  });

  it("rolls back balance, transaction and delivery when a middle step fails", async () => {
    const accountId = await insertAccount(pool);
    await insertWebhook(pool);

    await expect(
      simulateTransaction(
        pool,
        {
          accountId,
          transferAmount: 500_000,
          content: "DH123456 payment",
          description: "",
        },
        {
          afterTransactionCreated: async () =>
            Promise.reject(new Error("injected failure")),
        },
      ),
    ).rejects.toThrow("injected failure");

    const account = await pool.query(
      "SELECT balance FROM sandbox_accounts WHERE id = $1",
      [accountId],
    );
    const transactions = await pool.query(
      "SELECT COUNT(*)::int AS count FROM transactions",
    );
    const deliveries = await pool.query(
      "SELECT COUNT(*)::int AS count FROM webhook_deliveries",
    );
    expect(account.rows[0].balance).toBe(100_000_000);
    expect(transactions.rows[0].count).toBe(0);
    expect(deliveries.rows[0].count).toBe(0);
  });

  it("does not lose balance updates for concurrent simulations", async () => {
    const accountId = await insertAccount(pool, 0);

    await Promise.all([
      simulateTransaction(pool, {
        accountId,
        transferAmount: 100,
        content: "first",
        description: "",
      }),
      simulateTransaction(pool, {
        accountId,
        transferAmount: 250,
        content: "second",
        description: "",
      }),
    ]);

    const account = await pool.query(
      "SELECT balance FROM sandbox_accounts WHERE id = $1",
      [accountId],
    );
    const accumulated = await pool.query(
      "SELECT accumulated FROM transactions ORDER BY transaction_date, id",
    );
    expect(account.rows[0].balance).toBe(350);
    expect(
      accumulated.rows.map((row) => row.accumulated).sort((a, b) => a - b),
    ).toEqual([100, 350]);
  });
});
