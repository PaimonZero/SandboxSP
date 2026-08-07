import type { Pool, PoolClient } from "pg";
import { AppError } from "../middleware/error-handler.js";
import { extractPaymentCode } from "./payment-code.js";
import { mapTransactionPayload, type SePayPayload } from "./payload-mapper.js";

export interface SimulateInput {
  accountId: number;
  transferAmount: number;
  content: string;
  description: string;
}

export interface SimulationHooks {
  afterTransactionCreated?: (client: PoolClient) => Promise<void>;
}

interface AccountRow {
  id: number;
  gateway: string;
  account_number: string;
  balance: number;
  is_active: boolean;
}

interface TransactionJoinedRow {
  id: number;
  gateway: string;
  transaction_date: Date;
  account_number: string;
  sub_account: string;
  code: string | null;
  content: string;
  transfer_type: "in";
  description: string;
  transfer_amount: number;
  accumulated: number;
  reference_code: string;
}

function toPayload(row: TransactionJoinedRow): SePayPayload {
  return mapTransactionPayload({
    id: row.id,
    gateway: row.gateway,
    transactionDate: row.transaction_date,
    accountNumber: row.account_number,
    subAccount: row.sub_account,
    code: row.code,
    content: row.content,
    transferType: row.transfer_type,
    description: row.description,
    transferAmount: row.transfer_amount,
    accumulated: row.accumulated,
    referenceCode: row.reference_code,
  });
}

function createReferenceCode(id: number, date: Date): string {
  const day = date.toISOString().slice(2, 10).replaceAll("-", "");
  return `FT${day}${String(id).padStart(10, "0")}`;
}

/** Locks the account and commits balance, transaction, and delivery snapshots atomically. */
export async function simulateTransaction(
  database: Pool,
  input: SimulateInput,
  hooks: SimulationHooks = {},
): Promise<{ transaction: SePayPayload; queuedDeliveries: number }> {
  const client = await database.connect();
  try {
    await client.query("BEGIN");

    const accountResult = await client.query<AccountRow>(
      `SELECT id, gateway, account_number, balance, is_active
       FROM sandbox_accounts WHERE id = $1 FOR UPDATE`,
      [input.accountId],
    );
    const account = accountResult.rows[0];
    if (!account)
      throw new AppError(404, "ACCOUNT_NOT_FOUND", "Sandbox account not found");
    if (!account.is_active)
      throw new AppError(
        409,
        "ACCOUNT_INACTIVE",
        "Sandbox account is inactive",
      );

    const accumulated = account.balance + input.transferAmount;
    if (!Number.isSafeInteger(accumulated)) {
      throw new AppError(
        422,
        "BALANCE_OUT_OF_RANGE",
        "Resulting balance exceeds safe integer range",
      );
    }

    const transactionDate = new Date();
    const idResult = await client.query<{ id: number }>(
      `SELECT nextval(pg_get_serial_sequence('transactions', 'id')) AS id`,
    );
    const transactionId = idResult.rows[0]!.id;
    const code = extractPaymentCode(input.content);
    const referenceCode = createReferenceCode(transactionId, transactionDate);

    await client.query(
      "UPDATE sandbox_accounts SET balance = $1, updated_at = NOW() WHERE id = $2",
      [accumulated, account.id],
    );

    await client.query(
      `INSERT INTO transactions
        (id, account_id, transaction_date, code, content, transfer_type, description,
         transfer_amount, accumulated, reference_code)
       VALUES ($1, $2, $3, $4, $5, 'in', $6, $7, $8, $9)`,
      [
        transactionId,
        account.id,
        transactionDate,
        code,
        input.content,
        input.description,
        input.transferAmount,
        accumulated,
        referenceCode,
      ],
    );

    await hooks.afterTransactionCreated?.(client);

    const payload = mapTransactionPayload({
      id: transactionId,
      gateway: account.gateway,
      transactionDate,
      accountNumber: account.account_number,
      subAccount: "",
      code,
      content: input.content,
      transferType: "in",
      description: input.description,
      transferAmount: input.transferAmount,
      accumulated,
      referenceCode,
    });

    const deliveries = await client.query(
      `INSERT INTO webhook_deliveries (transaction_id, webhook_id, status, payload)
       SELECT $1, id, 'pending', $2::jsonb FROM webhooks WHERE is_active = TRUE
       RETURNING id`,
      [transactionId, JSON.stringify(payload)],
    );

    await client.query("COMMIT");
    return { transaction: payload, queuedDeliveries: deliveries.rowCount ?? 0 };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function listTransactions(
  database: Pool,
): Promise<SePayPayload[]> {
  const result = await database.query<TransactionJoinedRow>(
    `SELECT t.*, a.gateway, a.account_number
     FROM transactions t JOIN sandbox_accounts a ON a.id = t.account_id
     ORDER BY t.id DESC`,
  );
  return result.rows.map(toPayload);
}

export async function getTransaction(
  database: Pool,
  id: number,
): Promise<SePayPayload> {
  const result = await database.query<TransactionJoinedRow>(
    `SELECT t.*, a.gateway, a.account_number
     FROM transactions t JOIN sandbox_accounts a ON a.id = t.account_id
     WHERE t.id = $1`,
    [id],
  );
  const transaction = result.rows[0];
  if (!transaction)
    throw new AppError(404, "TRANSACTION_NOT_FOUND", "Transaction not found");
  return toPayload(transaction);
}
